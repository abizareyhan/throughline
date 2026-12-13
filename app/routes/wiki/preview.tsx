// In-app Wiki tab: the real wiki (live, sanitised like a publish) with edit affordances.
import { and, eq, inArray, isNull } from "drizzle-orm";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { WikiLangSwitch } from "~/features/wiki/lang";
import { localizeModel, localizePage, resolveWikiLang } from "~/features/wiki/lang.server";
import { useContentLang } from "~/workspace/contentLang";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { CustomizeDrawer } from "~/features/wiki/Customize";
import { loadPreviewDocPage, loadPreviewModel, wikiStatus } from "~/features/wiki/data.server";
import { DocView, type LinkCtx } from "~/features/wiki/DocView";
import { EditPill, FeaturedDialog, SectionViewMenu, TextDialog } from "~/features/wiki/EditDialogs";
import { orderedGridItems, WikiFooter, WikiHeader, WikiHome } from "~/features/wiki/Home";
import { PUBLISHABLE_KINDS, type WikiModel } from "~/features/wiki/model";
import { ThemedRoot } from "~/features/wiki/PublicShell";
import { PublishPanel, useWikiStatus } from "~/features/wiki/PublishPanel";
import type { WikiSettingsExt } from "~/features/wiki/theme";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { useT } from "~/i18n/react";
import { requireWorld } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import type { WikiGridItem } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";
import type { Route } from "./+types/preview";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await requireWorld(request, params.worldId);
  const pageId = new URL(request.url).searchParams.get("page");
  // Preview in the chosen content language (?lang=), from LIVE translations sanitised like a publish.
  const lang = resolveWikiLang(request, world);
  const [model, status, page, hiddenDocs] = await Promise.all([
    loadPreviewModel(world).then((m) => localizeModel(m, world.id, lang, "live")),
    wikiStatus(world),
    pageId ? loadPreviewDocPage(world, pageId).then((p) => (p ? localizePage(p, world.id, lang, "live") : null)) : Promise.resolve(null),
    db
      .select({ id: schema.documents.id, title: schema.documents.title, kind: schema.documents.kind })
      .from(schema.documents)
      .where(and(eq(schema.documents.worldId, world.id), eq(schema.documents.hidden, true), isNull(schema.documents.archivedAt), inArray(schema.documents.kind, [...PUBLISHABLE_KINDS]))),
  ]);
  return { model, status, page, pageId, hiddenDocs };
}

type Device = "desktop" | "tablet" | "phone";
const DEVICE_WIDTH: Record<Device, string> = { desktop: "100%", tablet: "820px", phone: "390px" };

export default function WikiPreview({ loaderData }: Route.ComponentProps) {
  const ws = useWorkspace();
  const navigate = useNavigate();
  const canCustomize = ws.role === "owner" || ws.role === "admin";
  const t = useT();
  const { status, setStatus, refresh } = useWikiStatus(loaderData.status);
  useEffect(() => setStatus(loaderData.status), [loaderData.status, setStatus]);

  // Local settings are authoritative while editing; saved (debounced) to PATCH /settings.
  const [settings, setSettings] = useState<WikiSettingsExt>(loaderData.model.settings);
  const pending = useRef<Partial<WikiSettingsExt>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // useWorkspace() returns a fresh object each render — keep it in a ref so callbacks stay stable.
  const wsRef = useRef(ws);
  wsRef.current = ws;
  const flush = useCallback(async () => {
    const patch = pending.current;
    pending.current = {};
    if (!Object.keys(patch).length) return;
    // `undefined` would be dropped by JSON (and the server merge would keep the old value) → send null.
    const wiki = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === undefined ? null : v]));
    try {
      await wsRef.current.api("settings", { method: "PATCH", body: { wiki } });
      wsRef.current.revalidate();
    } catch {
      /* toast shown */
    }
  }, []);
  const update = useCallback(
    (patch: Partial<WikiSettingsExt>) => {
      setSettings((s) => ({ ...s, ...patch }));
      pending.current = { ...pending.current, ...patch };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 450);
    },
    [flush],
  );
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      void flush();
    },
    [flush],
  );

  const model: WikiModel = useMemo(() => ({ ...loaderData.model, settings }), [loaderData.model, settings]);
  const [device, setDevice] = useState<Device>("desktop");
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [gridEdit, setGridEdit] = useState<WikiGridItem[] | null>(null);
  const [dialog, setDialog] = useState<null | "featured" | "title" | "footer">(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Follow the workspace content language when the URL doesn't pick one.
  const contentLang = useContentLang();
  const [params] = useSearchParams();
  const previewLang = loaderData.model.lang;
  useEffect(() => {
    if (!params.get("lang") && contentLang.multi && previewLang && contentLang.lang !== previewLang.current) {
      const next = new URLSearchParams(params);
      next.set("lang", contentLang.lang);
      navigate(`?${next.toString()}`, { replace: true, preventScrollReset: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const langQ = previewLang && previewLang.current !== previewLang.default ? `&lang=${previewLang.current}` : "";

  const links: LinkCtx = useMemo(() => {
    const ids = new Set(model.docs.map((d) => d.id));
    return {
      linkFor: (id: string) => (ids.has(id) ? `${ws.base}/wiki?page=${encodeURIComponent(id)}${langQ}` : null),
      Link: ({ to, className, children }) => (
        <Link to={to} className={className}>
          {children}
        </Link>
      ),
    };
  }, [model.docs, ws.base, langQ]);

  // Block body: Element.scrollTo() returns a Promise in current Chromium, which must not be the effect's cleanup.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [loaderData.pageId]);

  const live = status.visibility !== "private" && !!status.publishedAt;
  const setMark = async (url: string | null) => {
    await ws.api("settings", { method: "PATCH", body: { iconUrl: url } }).catch(() => null);
    ws.revalidate();
  };
  const setDocHidden = (id: string, hidden: boolean) => void ws.updateDoc(id, { hidden });

  const slots = canCustomize
    ? {
        mark: (
          <MediaPicker
            align="start"
            onSelect={(m) => setMark(m.url)}
            trigger={
              <button className="absolute -bottom-1 left-6 grid h-5 w-5 place-items-center rounded-full bg-neutral-950/80 text-white ring-1 ring-white/20 hover:bg-neutral-800" aria-label={t("wikiAdmin.preview.changeMark")}>
                <Icon name="pencil" size={10} />
              </button>
            }
          />
        ),
        featured: (
          <EditPill icon="gallery-horizontal-end" onClick={() => setDialog("featured")}>
            {t("wikiAdmin.featured.title")}
          </EditPill>
        ),
        banner: (
          <span className="flex gap-1.5">
            <MediaPicker align="end" onSelect={(m) => update({ bannerUrl: m.url })} trigger={<EditPill icon="image">{settings.bannerUrl ? t("wikiAdmin.preview.changeBanner") : t("wikiAdmin.preview.setBanner")}</EditPill>} />
            {settings.bannerUrl && (
              <EditPill icon="x" onClick={() => update({ bannerUrl: undefined })}>
                {t("common.remove")}
              </EditPill>
            )}
          </span>
        ),
        title: (
          <EditPill icon="pencil" onClick={() => setDialog("title")} className="mt-2 shrink-0">
            {t("common.edit")}
          </EditPill>
        ),
        grid: gridEdit ? (
          <span className="flex gap-1.5">
            <EditPill
              icon="rotate-ccw"
              onClick={() => {
                update({ grid: undefined });
                setGridEdit(null);
              }}
            >
              {t("common.reset")}
            </EditPill>
            <EditPill icon="x" onClick={() => setGridEdit(null)}>
              {t("common.cancel")}
            </EditPill>
            <EditPill
              icon="check"
              onClick={() => {
                update({ grid: gridEdit });
                setGridEdit(null);
              }}
              className="bg-emerald-600/90 hover:bg-emerald-600"
            >
              {t("common.done")}
            </EditPill>
          </span>
        ) : (
          <EditPill icon="layout-dashboard" onClick={() => setGridEdit(orderedGridItems(model))}>
            {t("wikiAdmin.preview.editLayout")}
          </EditPill>
        ),
        footer: (
          <EditPill icon="pencil" onClick={() => setDialog("footer")}>
            {t("wikiAdmin.preview.changeFooter")}
          </EditPill>
        ),
        section: (key: string) => <SectionViewMenu value={settings.sectionViews?.[key] ?? (key.startsWith("kind:") ? "list" : "grid")} onChange={(v) => update({ sectionViews: { ...settings.sectionViews, [key]: v } })} />,
      }
    : undefined;

  const page = loaderData.page;

  return (
    <div className="absolute inset-0 flex flex-col">
      <div className="relative min-h-0 flex-1 p-3 pb-20">
        {customizeOpen && canCustomize && (
          <CustomizeDrawer model={model} settings={settings} update={update} hiddenDocs={loaderData.hiddenDocs} setDocHidden={setDocHidden} onClose={() => setCustomizeOpen(false)} />
        )}
        <div
          ref={scrollRef}
          className={cn("scrollbar-thin mx-auto h-full overflow-y-auto shadow-2xl transition-[max-width] duration-300", device === "desktop" ? "rounded-2xl" : "rounded-[28px] border-[6px] border-neutral-800")}
          style={{ maxWidth: DEVICE_WIDTH[device] }}
        >
          <ThemedRoot settings={settings} className="min-h-full pb-4" lang={previewLang?.current}>
            <div className="pt-1" />
            <WikiHeader
              model={model}
              links={links}
              homeHref={`${ws.base}/wiki${langQ ? `?${langQ.slice(1)}` : ""}`}
              markSlot={slots?.mark}
              right={previewLang && previewLang.enabled.length > 1 ? <WikiLangSwitch lang={previewLang} /> : null}
            />
            {loaderData.pageId ? (
              page ? (
                <>
                  <DocView
                    key={page.doc.id}
                    page={page}
                    model={model}
                    links={links}
                    toolbar={
                      <>
                        <button onClick={() => navigate(`${ws.base}/wiki`)} className="wk-btn !py-0.5 text-xs">
                          <Icon name="arrow-left" size={12} /> {t("wikiAdmin.preview.wikiHome")}
                        </button>
                        {ws.canEdit && (
                          <button onClick={() => navigate(ws.docHref(page.doc.id))} className="wk-btn !py-0.5 text-xs">
                            <Icon name="pencil" size={12} /> {t("common.edit")}
                          </button>
                        )}
                      </>
                    }
                  />
                  <div className="mx-auto max-w-5xl px-5 @3xl:px-10">
                    <WikiFooter model={model} slot={slots?.footer} />
                  </div>
                </>
              ) : (
                <div className="wk-muted mx-auto max-w-md p-12 text-center">
                  <Icon name="eye-off" size={28} className="mx-auto mb-3" />
                  {t("wikiAdmin.preview.notInWiki")}
                  <div className="mt-4">
                    <Link to={`${ws.base}/wiki`} className="wk-btn">
                      {t("wikiAdmin.preview.backToWiki")}
                    </Link>
                  </div>
                </div>
              )
            ) : (
              <WikiHome model={model} links={links} slots={slots} layoutEditing={gridEdit ? { items: gridEdit, onChange: setGridEdit } : null} />
            )}
          </ThemedRoot>
        </div>
      </div>

      {/* Bottom bar: Customize · device preview · Publish */}
      <div className="panel-raised absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full p-1.5 shadow-2xl">
        <Tooltip content={canCustomize ? t("wikiAdmin.preview.customizeTip") : t("wikiAdmin.preview.customizeAdminsOnly")}>
          <span>
            <Button size="sm" variant={customizeOpen ? "panel" : "ghost"} className="rounded-full" disabled={!canCustomize} onClick={() => setCustomizeOpen((o) => !o)}>
              <Icon name="paintbrush" size={13} /> {t("wikiAdmin.preview.customize")}
            </Button>
          </span>
        </Tooltip>
        <div className="flex items-center rounded-full bg-white/5 p-0.5" role="radiogroup" aria-label={t("wikiAdmin.preview.previewSize")}>
          {(
            [
              ["desktop", "monitor", t("wikiAdmin.preview.desktop")],
              ["tablet", "tablet", t("wikiAdmin.preview.tablet")],
              ["phone", "smartphone", t("wikiAdmin.preview.phone")],
            ] as const
          ).map(([id, icon, label]) => (
            <Tooltip key={id} content={label}>
              <button role="radio" aria-checked={device === id} aria-label={label} onClick={() => setDevice(id)} className={cn("grid h-7 w-8 place-items-center rounded-full transition", device === id ? "bg-white/15 text-fg" : "text-muted hover:text-fg")}>
                <Icon name={icon} size={14} />
              </button>
            </Tooltip>
          ))}
        </div>
        {live && (
          <Tooltip content={t("wikiAdmin.publish.openLive")}>
            <a href={status.url} target="_blank" rel="noreferrer" className="grid h-7 w-8 place-items-center rounded-full text-muted hover:text-fg" aria-label={t("wikiAdmin.publish.openLive")}>
              <Icon name="external-link" size={14} />
            </a>
          </Tooltip>
        )}
        <PublishPanel settings={settings} update={update} status={status} setStatus={setStatus} refresh={refresh} canPublish={canCustomize} />
      </div>

      <FeaturedDialog open={dialog === "featured"} onOpenChange={(o) => setDialog(o ? "featured" : null)} model={model} value={settings.featuredIds ?? []} onSave={(ids) => update({ featuredIds: ids })} />
      <TextDialog
        open={dialog === "title"}
        onOpenChange={(o) => setDialog(o ? "title" : null)}
        title={t("wikiAdmin.preview.renameTitle")}
        description={t("wikiAdmin.preview.renameDescription")}
        fields={[
          { key: "title", label: t("wikiAdmin.preview.fieldTitle"), value: settings.title ?? "", placeholder: ws.world.name },
          { key: "description", label: t("common.description"), value: settings.description ?? "", placeholder: ws.world.description || t("wikiAdmin.preview.descriptionPlaceholder"), multiline: true },
        ]}
        onSave={(v) => update({ title: v.title.trim() || undefined, description: v.description.trim() || undefined })}
      />
      <TextDialog
        open={dialog === "footer"}
        onOpenChange={(o) => setDialog(o ? "footer" : null)}
        title={t("wikiAdmin.preview.changeFooter")}
        description={t("wikiAdmin.preview.footerDescription")}
        fields={[{ key: "footer", label: t("wikiAdmin.preview.footerText"), value: settings.footer ?? "", placeholder: t("wikiAdmin.preview.footerPlaceholder"), multiline: true, maxLength: 300 }]}
        onSave={(v) => update({ footer: v.footer.trim() || undefined })}
      />
    </div>
  );
}
