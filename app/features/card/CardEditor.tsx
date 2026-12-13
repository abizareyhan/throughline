import { useMemo, useRef, useState } from "react";
import { useYMapValue } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import { Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useLocalState } from "~/components/ui/useLocalState";
import type { CardAppearance, CoverLooksDisplay, CoverShape, CoverSize, PropertyDef, PropertyEntry, TemporalValue } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";
import { useContentWidth } from "~/workspace/contentWidth";
import type { DocEditorProps } from "~/workspace/editor-types";
import { useTerms } from "~/workspace/terms";
import { Backlinks } from "./Backlinks";
import { Cover } from "./Cover";
import { PROP_GRID, PROP_LABEL, Properties } from "./Properties";
import { TypeMenu, mergeTypeProps } from "./TypeMenu";
import { TimelineAppearances } from "~/features/timeline/TimelineAppearances";
import { useSidebarSync } from "./useSidebarSync";
import type { PropTranslation } from "~/i18n/content";
import { useT } from "~/i18n/react";
import { TextBlock } from "./TextBlock";
import { TranslationBar, UntranslatedOverlay, useEditorLang, useFragmentFilled, useStartTranslation } from "./translation";

interface FullType {
  id: string;
  parentId: string | null;
  properties: PropertyDef[];
  settings: { imageOrientation: CoverShape };
}

function Aliases({ aliases, readOnly, onChange, source }: { aliases: string[]; readOnly?: boolean; onChange: (a: string[]) => void; source?: string[] }) {
  const [draft, setDraft] = useState("");
  const t = useT();
  const commit = () => {
    const v = draft.trim();
    if (v && !aliases.includes(v)) onChange([...aliases, v]);
    setDraft("");
  };
  if (readOnly && !aliases.length && !source?.length) return null;
  return (
    <div className={PROP_GRID}>
      <span className={cn(PROP_LABEL, "col-start-1 row-start-1")}>
        <Icon name="tag" size={14} className="shrink-0 opacity-80" />
        <span className="leading-snug @md:truncate">{t("card.aliases")}</span>
      </span>
      <div className="col-span-2 row-start-2 flex min-h-7 flex-wrap items-center gap-1 rounded-md py-0.5 pr-1.5 pl-6 transition focus-within:bg-white/[0.08] hover:bg-white/[0.05] @md:col-span-1 @md:col-start-2 @md:row-start-1 @md:px-1.5">
        {/* Translating without translated aliases yet: the default-language aliases, greyed. */}
        {!aliases.length &&
          source?.map((a) => (
            <span key={`src-${a}`} className="flex h-6 items-center rounded-md border border-dashed border-line px-2 text-xs opacity-50">
              {a}
            </span>
          ))}
        {aliases.map((a) => (
          <span key={a} className="flex h-6 items-center gap-1 rounded-md border border-line bg-white/[0.04] pr-1 pl-2 text-xs">
            {a}
            {!readOnly && (
              <button type="button" aria-label={t("card.removeAlias", { name: a })} onClick={() => onChange(aliases.filter((x) => x !== a))} className="opacity-40 hover:opacity-100">
                <Icon name="x" size={11} />
              </button>
            )}
          </span>
        ))}
        {!readOnly && (
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") (e.preventDefault(), commit());
              if (e.key === "Escape") setDraft("");
              if (e.key === "Backspace" && !draft && aliases.length) onChange(aliases.slice(0, -1));
            }}
            placeholder={aliases.length ? "" : t("card.newAlias")}
            aria-label={t("card.newAlias")}
            className="h-6 min-w-20 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted/60"
          />
        )}
      </div>
    </div>
  );
}

export default function CardEditor({ doc, collab, embedded, readOnly }: DocEditorProps) {
  const ws = useWorkspace();
  const t = useTerms();
  useSidebarSync(collab);
  const [title, setTitle] = useYMapValue<string>(collab.meta, "title", doc.title);
  const [aliases, setAliases] = useYMapValue<string[]>(collab.meta, "aliases", doc.aliases ?? []);
  const [properties, setProperties] = useYMapValue<PropertyEntry[]>(collab.meta, "properties", []);
  const [contexts, setContexts] = useYMapValue<string[]>(collab.meta, "contexts", (doc.meta as any)?.contexts ?? []);
  const [typeId, setTypeId] = useYMapValue<string | null>(collab.meta, "typeId", doc.typeId);
  const [coverUrl, setCoverUrl] = useYMapValue<string | null>(collab.meta, "coverUrl", doc.coverUrl);
  const [orientation, setOrientation] = useYMapValue<CoverShape>(collab.meta, "coverOrientation", doc.coverOrientation ?? "portrait");
  const [coverSize, setCoverSize] = useYMapValue<CoverSize>(collab.meta, "coverSize", (doc.meta as any)?.coverSize ?? "md");
  const [coverFocus, setCoverFocus] = useYMapValue<{ x: number; y: number } | null>(collab.meta, "coverFocus", (doc.meta as any)?.coverFocus ?? null);
  const [appearances, setAppearances] = useYMapValue<CardAppearance[]>(collab.meta, "appearances", (doc.meta as any)?.appearances ?? []);
  const [coverTemporal, setCoverTemporal] = useYMapValue<TemporalValue[]>(collab.meta, "coverTemporal", (doc.meta as any)?.coverTemporal ?? []);
  const [coverLooks, setCoverLooks] = useYMapValue<CoverLooksDisplay>(collab.meta, "coverLooks", (doc.meta as any)?.coverLooks ?? "dots");
  const [hidden, setHidden] = useYMapValue<boolean>(collab.meta, "hidden", doc.hidden);
  const [showLinks, setShowLinks] = useLocalState("tl:card-links-open", false);
  const landscape = orientation === "landscape";
  const tr = useT();

  // Content translation: title@<lang>, aliases@<lang>, props@<lang> and the body@<lang> twin.
  const L = useEditorLang();
  const [trTitle, setTrTitle] = useYMapValue<string>(collab.meta, `title@${L.lang}`, "");
  const [trAliases, setTrAliases] = useYMapValue<string[]>(collab.meta, `aliases@${L.lang}`, []);
  const [trProps] = useYMapValue<Record<string, PropTranslation>>(collab.meta, `props@${L.lang}`, {});
  const field = L.translating ? `body@${L.lang}` : "body";
  const sourceFilled = useFragmentFilled(collab, "body");
  const filled = useFragmentFilled(collab, field);
  const startTranslation = useStartTranslation(collab);
  const titleRef = useRef(title);
  titleRef.current = title;
  const bodyBlocks = useMemo(() => ({ meta: collab.meta, title: () => titleRef.current }), [collab.meta]);
  const setPropTr = (id: string, patch: PropTranslation) => {
    const key = `props@${L.lang}`;
    const cur = (collab.meta.get(key) as Record<string, PropTranslation> | undefined) ?? {};
    const next: Record<string, unknown> = { ...(cur[id] ?? {}), ...patch };
    for (const [k, v] of Object.entries(next)) if (v == null || v === "" || (Array.isArray(v) && !v.length) || (typeof v === "object" && !Array.isArray(v) && !Object.keys(v as object).length)) delete next[k];
    collab.meta.set(key, { ...cur, [id]: next });
  };

  const changeType = async (next: string | null) => {
    if (!next) {
      collab.ydoc.transact(() => {
        setTypeId(null);
        setProperties(properties.map((p) => ({ ...p, fromType: false })));
      });
      return;
    }
    const { types } = await ws.api<{ types: FullType[] }>("types");
    const byId = new Map(types.map((t) => [t.id, t]));
    const chain: FullType[] = [];
    let t = byId.get(next);
    while (t) {
      chain.unshift(t);
      t = t.parentId ? byId.get(t.parentId) : undefined;
    }
    const defs = chain.flatMap((c) => c.properties);
    collab.ydoc.transact(() => {
      setTypeId(next);
      setProperties(mergeTypeProps(properties, defs));
      if (!coverUrl) setOrientation(chain[chain.length - 1]?.settings?.imageOrientation ?? "portrait");
    });
  };

  const cover = (
    <Cover
      url={coverUrl}
      shape={orientation}
      size={coverSize}
      focus={coverFocus}
      appearances={appearances}
      coverTemporal={coverTemporal}
      looksDisplay={coverLooks}
      readOnly={readOnly}
      title={title}
      onChange={(p) =>
        collab.ydoc.transact(() => {
          if ("coverUrl" in p) {
            setCoverUrl(p.coverUrl ?? null);
            if (!p.coverUrl) setCoverFocus(null);
          }
          if (p.coverOrientation) setOrientation(p.coverOrientation);
          if (p.coverSize) setCoverSize(p.coverSize);
          if (p.coverFocus !== undefined) setCoverFocus(p.coverFocus);
          if (p.appearances) setAppearances(p.appearances);
          if (p.coverTemporal) setCoverTemporal(p.coverTemporal);
          if (p.coverLooks) setCoverLooks(p.coverLooks);
        })
      }
    />
  );

  const { maxWidthClass } = useContentWidth();

  return (
    <div className={cn("@container h-full overflow-y-auto scrollbar-thin", embedded && "text-[13px]")}>
      <div className={cn("mx-auto px-3.5 pb-24 sm:px-5 @md:px-12", maxWidthClass, embedded ? "pt-4 sm:pt-5" : "pt-5 sm:pt-9")} lang={L.lang}>
        {landscape && !embedded && <div className="mb-7">{cover}</div>}
        {L.translating && !embedded && (
          <TranslationBar noteState={sourceFilled ? filled : null} titleMissing={!!title.trim() && !trTitle.trim()} readOnly={readOnly} />
        )}
        <div className="flex flex-col-reverse gap-6 @xl:flex-row @xl:gap-10">
          <div className="min-w-0 flex-1">
            <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
              <TypeMenu
                typeId={typeId}
                readOnly={readOnly}
                onChange={changeType}
                onFreeze={() => setProperties(properties.map((p) => ({ ...p, fromType: false })))}
              />
              {hidden ? (
                <Tooltip content={tr("card.hiddenFromWiki")}>
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => setHidden(false)}
                    className="flex h-7 items-center gap-1.5 rounded-lg bg-rose-500/10 px-2 text-xs font-medium text-rose-300 transition enabled:hover:bg-rose-500/20"
                  >
                    <Icon name="eye-off" size={13} /> {tr("card.hiddenChip")}
                  </button>
                </Tooltip>
              ) : (
                !readOnly && (
                  <Tooltip content={tr("card.visibleOnWiki")}>
                    <button
                      type="button"
                      aria-label={tr("card.hideFromWiki")}
                      onClick={() => setHidden(true)}
                      className="grid h-7 w-7 place-items-center rounded-lg text-muted/70 transition hover:bg-white/5 hover:text-fg"
                    >
                      <Icon name="eye" size={14} />
                    </button>
                  </Tooltip>
                )
              )}
            </div>
            <textarea
              value={L.translating ? trTitle : title}
              rows={1}
              readOnly={readOnly}
              onChange={(e) => (L.translating ? setTrTitle : setTitle)(e.target.value.replace(/\n/g, ""))}
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
              placeholder={L.translating && title ? title : tr("card.newCard")}
              aria-label={tr("card.nameLabel")}
              className={cn(
                "font-heading block w-full resize-none bg-transparent leading-[1.15] font-bold tracking-[-0.015em] outline-none [field-sizing:content] placeholder:text-muted/40",
                embedded ? "text-[24px]" : "text-[30px] @xl:text-[34px]",
              )}
            />
            <div className="mt-5 space-y-2 @md:space-y-px">
              <Aliases
                aliases={L.translating ? trAliases : aliases}
                source={L.translating ? aliases : undefined}
                readOnly={readOnly}
                onChange={L.translating ? setTrAliases : setAliases}
              />
              <Properties
                props={properties}
                typeId={typeId}
                readOnly={readOnly}
                onChange={setProperties}
                contexts={contexts}
                onContextsChange={setContexts}
                translation={L.translating ? { lang: L.lang, langName: L.name(L.lang), values: trProps, onChange: setPropTr } : undefined}
              />
            </div>
          </div>
          {!landscape && !embedded && cover}
        </div>

        <div className="mt-6" lang={L.lang}>
          {L.translating && sourceFilled && !filled ? (
            <UntranslatedOverlay readOnly={readOnly} onTranslate={() => startTranslation("body")}>
              <TextBlock key="body:source" collab={collab} field="body" readOnly excludeCardId={doc.id} blocks={bodyBlocks} className="tl-page" />
            </UntranslatedOverlay>
          ) : (
            <TextBlock key={field} collab={collab} field={field} readOnly={readOnly} excludeCardId={doc.id} blocks={bodyBlocks} className="tl-page min-h-40" />
          )}
        </div>

        {!embedded && (
          <div className="mt-14 border-t border-line/60 pt-3">
            <button onClick={() => setShowLinks(!showLinks)} className="flex items-center gap-1.5 text-xs text-muted hover:text-fg">
              <Icon name="waypoints" size={13} /> {tr("card.connections")}
              <Icon name={showLinks ? "chevron-down" : "chevron-right"} size={12} />
            </button>
            {showLinks && (
              <div className="mt-3 space-y-4">
                <Backlinks docId={doc.id} refreshKey={title} />
                <TimelineAppearances cardId={doc.id} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
