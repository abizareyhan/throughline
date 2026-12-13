import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Icon } from "~/components/ui/Icon";
import { Lightbox } from "~/components/ui/Lightbox";
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { useT } from "~/i18n/react";
import { newId } from "~/lib/ids";
import { lookRules, looksOf, normalizeLooks, primaryLook } from "~/lib/looks";
import { COVER_SHAPES, COVER_SIZES, type CardAppearance, type CoverLooksDisplay, type CoverShape, type CoverSize, type TemporalValue } from "~/lib/types";
import { LooksDialog } from "./LooksDialog";

const ASPECT: Record<CoverShape, string> = {
  portrait: "aspect-[3/4]",
  square: "aspect-square",
  wide: "aspect-[4/3]",
  landscape: "aspect-video",
};

/** Side-cover width per shape and size (the card editor is an @container). */
const SIDE_WIDTH: Record<Exclude<CoverShape, "landscape">, Record<CoverSize, string>> = {
  portrait: { sm: "w-28 @xl:w-36", md: "w-36 @xl:w-48", lg: "w-48 @xl:w-64" },
  square: { sm: "w-28 @xl:w-36", md: "w-36 @xl:w-48", lg: "w-48 @xl:w-60" },
  wide: { sm: "w-36 @xl:w-48", md: "w-48 @xl:w-64", lg: "w-60 @xl:w-80" },
};

/** Banner height per size, so a wide pane doesn't turn a 16:9 cover into a wall. */
const BANNER_HEIGHT: Record<CoverSize, string> = {
  sm: "h-32 @xl:h-40",
  md: "h-44 @xl:h-56",
  lg: "h-56 @xl:h-72",
};

const SHAPE_ICON: Record<CoverShape, string> = {
  portrait: "rectangle-vertical",
  square: "square",
  wide: "rectangle-horizontal",
  landscape: "panel-top",
};

const SHAPE_RATIO: Partial<Record<CoverShape, string>> = { portrait: "3:4", square: "1:1", wide: "4:3" };
const PICKER_ORIENTATION = { portrait: "portrait", square: "square", wide: "landscape", landscape: "landscape" } as const;

const TOOLBAR_POS: Record<CoverShape, string> = {
  portrait: "bottom-2 right-2",
  square: "bottom-2 right-2",
  wide: "bottom-2.5 right-2.5",
  landscape: "bottom-3 right-3",
};

export interface CoverChange {
  coverUrl?: string | null;
  coverFocus?: { x: number; y: number } | null;
  coverOrientation?: CoverShape;
  coverSize?: CoverSize;
  appearances?: CardAppearance[];
  coverTemporal?: TemporalValue[];
  coverLooks?: CoverLooksDisplay;
}

/**
 * A card's cover. A card can have several looks (outfits, ages, a place before and after…): the
 * primary one is the cover everywhere else, the others can be browsed here (dots or a thumbnail
 * strip, per card), managed in the Looks dialog, and — in temporal worlds — shown by period.
 */
export function Cover({
  url,
  shape: rawShape,
  size = "md",
  focus,
  appearances = [],
  coverTemporal = [],
  looksDisplay = "dots",
  readOnly,
  onChange,
  title,
}: {
  url: string | null;
  shape: CoverShape;
  size?: CoverSize;
  focus?: { x: number; y: number } | null;
  appearances?: CardAppearance[];
  coverTemporal?: TemporalValue[];
  looksDisplay?: CoverLooksDisplay;
  readOnly?: boolean;
  onChange: (p: CoverChange) => void;
  title?: string;
}) {
  const t = useT();
  const [cropping, setCropping] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  /** The look being viewed on the cover (browsing doesn't change the primary). */
  const [viewId, setViewId] = useState<string | null>(null);
  /** The cover URL that failed to load (its file is gone): shown as a "missing image" tile instead. */
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const shape: CoverShape = (COVER_SHAPES as readonly string[]).includes(rawShape) ? rawShape : "portrait";
  const banner = shape === "landscape";
  const looks = useMemo(() => looksOf({ appearances, coverUrl: url, coverFocus: focus }), [appearances, url, focus]);
  const rules = useMemo(() => lookRules({ appearances, coverTemporal }), [appearances, coverTemporal]);
  const current = looks.find((a) => a.id === viewId) ?? primaryLook(looks);
  const index = current ? looks.indexOf(current) : -1;
  const many = looks.length > 1;
  const lookName = (a: CardAppearance, i = looks.indexOf(a)) => a.label || (a.isDefault ? t("card.looks.primary") : t("card.looks.untitled", { n: i + 1 }));

  const displayUrl = current?.url ?? null;
  const fx = current?.focus?.x ?? 50;
  const fy = current?.focus?.y ?? 35;

  // A server-rendered cover can fail before React attaches onError: catch that on mount too.
  const coverImg = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = coverImg.current;
    if (el && el.complete && el.naturalWidth === 0 && displayUrl) setBrokenUrl(displayUrl);
  }, [displayUrl]);

  useEffect(() => {
    if (!cropping) return;
    const onKeyDown = (e: KeyboardEvent) => e.key === "Escape" && setCropping(false);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cropping]);

  // ── edits (always written back as a whole: looks, rules, and the mirrored cover URL / focus) ──
  const commit = (nextLooks: CardAppearance[], nextRules: TemporalValue[] = rules) => {
    const n = normalizeLooks({ appearances: nextLooks, coverTemporal: nextRules });
    onChange({ appearances: n.appearances, coverTemporal: n.coverTemporal, coverUrl: n.coverUrl, coverFocus: n.coverFocus });
  };
  const withUndo = (message: string, edit: () => void) => {
    const before: CoverChange = { appearances: looks, coverTemporal: rules, coverUrl: url ?? null, coverFocus: focus ?? null };
    edit();
    toast(message, { action: { label: t("common.undo"), onClick: () => onChange(before) } });
  };
  const addLooks = (urls: string[]) => {
    if (!urls.length) return;
    const added = urls.map((u, i) => ({ id: newId(), url: u, label: "", isDefault: !looks.length && i === 0, focus: { x: 50, y: 35 } }));
    commit([...looks, ...added]);
    setViewId(added[added.length - 1].id);
  };
  const replaceCurrent = (newUrl: string) => (current ? commit(looks.map((a) => (a.id === current.id ? { ...a, url: newUrl } : a))) : addLooks([newUrl]));
  const removeLook = (id: string) => withUndo(looks.length > 1 ? t("card.looks.removed") : t("card.cover.removed"), () => commit(looks.filter((a) => a.id !== id)));
  const step = (dir: 1 | -1) => many && setViewId(looks[(index + dir + looks.length) % looks.length].id);

  const frame = banner ? cn("w-full", BANNER_HEIGHT[size]) : cn("w-full", ASPECT[shape]);
  const column = banner ? "w-full" : cn("self-start", SIDE_WIDTH[shape][size]);

  // The shown look's image is missing: readers see no cover; editors get a tile to pick a new one.
  if (displayUrl && displayUrl === brokenUrl) {
    if (readOnly) return null;
    return (
      <MediaPicker
        accept="image"
        seed={title}
        orientation={PICKER_ORIENTATION[shape]}
        onSelect={(m) => {
          setBrokenUrl(null);
          replaceCurrent(m.url);
        }}
        trigger={
          <button type="button" className={cn("grid shrink-0 place-items-center rounded-xl border border-dashed border-line text-xs text-muted transition hover:border-fg/30 hover:bg-white/5 hover:text-fg", column, "h-28 @xl:h-36")}>
            <span className="flex flex-col items-center gap-1.5 px-3 text-center">
              <Icon name="image-off" size={18} /> {t("card.cover.missing")}
            </span>
          </button>
        }
      />
    );
  }

  if (!displayUrl) {
    if (readOnly) return null;
    return (
      <MediaPicker
        accept="image"
        seed={title}
        orientation={PICKER_ORIENTATION[shape]}
        onSelectMany={(list) => addLooks(list.map((m) => m.url))}
        trigger={
          <button type="button" className={cn("grid shrink-0 place-items-center rounded-xl border border-dashed border-line text-xs text-muted transition hover:border-fg/30 hover:bg-white/5 hover:text-fg", column, "h-28 @xl:h-36")}>
            <span className="flex flex-col items-center gap-1.5">
              <Icon name="image-plus" size={18} /> {t("card.cover.add")}
            </span>
          </button>
        }
      />
    );
  }

  const isCompact = !banner && (size === "sm" || (size === "md" && shape !== "wide"));
  const btn = cn("grid shrink-0 place-items-center text-white/80 transition hover:bg-white/15 hover:text-white active:scale-95", isCompact ? "h-6 w-6 rounded-md" : "h-7 w-7 rounded-lg");
  const iconSize = isCompact ? 13 : 14;
  const showSwitch = many && !cropping && (looksDisplay !== "off" || !readOnly);

  const strip = many && looksDisplay === "strip" && !cropping && (
    <div className={cn("flex gap-1 overflow-x-auto scrollbar-thin", banner ? "absolute bottom-2 left-2 z-10 max-w-[60%] rounded-lg bg-black/45 p-1 backdrop-blur-md" : "pb-0.5")} onClick={(e) => e.stopPropagation()}>
      {looks.map((a, i) => (
        <Tooltip key={a.id} content={lookName(a, i)}>
          <button
            type="button"
            aria-label={lookName(a, i)}
            aria-current={a.id === current?.id || undefined}
            onClick={() => setViewId(a.id)}
            className={cn("relative h-9 w-9 shrink-0 overflow-hidden rounded-md border-2 transition", a.id === current?.id ? "border-accent" : "border-transparent opacity-70 hover:opacity-100")}
          >
            <img src={a.url} alt="" draggable={false} className="h-full w-full object-cover" style={{ objectPosition: `${a.focus?.x ?? 50}% ${a.focus?.y ?? 35}%` }} />
          </button>
        </Tooltip>
      ))}
    </div>
  );

  const settings = (
    <div className="space-y-2.5">
      <div>
        <div className="px-1 pb-1 text-[11px] font-semibold tracking-wider text-muted uppercase">{t("card.cover.shape")}</div>
        <div className="space-y-0.5">
          {COVER_SHAPES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChange({ coverOrientation: s })}
              className={cn("flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs transition", s === shape ? "bg-accent/15 font-medium text-accent" : "text-fg/80 hover:bg-white/5 hover:text-fg")}
            >
              <span className="flex items-center gap-2">
                <Icon name={SHAPE_ICON[s]} size={14} className="opacity-70" /> {t(`card.cover.${s}`)}
              </span>
              <span className="text-[10px] text-muted">{SHAPE_RATIO[s] ?? t("card.cover.fullWidth")}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="border-t border-line/60 pt-2">
        <div className="px-1 pb-1 text-[11px] font-semibold tracking-wider text-muted uppercase">{t("card.cover.size")}</div>
        <div className="grid grid-cols-3 gap-1 px-0.5">
          {COVER_SIZES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={s === size}
              onClick={() => onChange({ coverSize: s })}
              className={cn("h-7 rounded-lg text-xs font-medium transition", s === size ? "bg-accent/20 text-accent ring-1 ring-accent/30" : "bg-white/[0.03] text-muted hover:bg-white/10 hover:text-fg")}
            >
              {t(`card.cover.${s}`)}
            </button>
          ))}
        </div>
      </div>
      {many && (
        <div className="border-t border-line/60 pt-2">
          <div className="px-1 pb-1 text-[11px] font-semibold tracking-wider text-muted uppercase">{t("card.looks.onCover")}</div>
          <div className="grid grid-cols-3 gap-1 px-0.5">
            {(["dots", "strip", "off"] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={d === looksDisplay}
                onClick={() => onChange({ coverLooks: d })}
                className={cn("h-7 rounded-lg text-xs font-medium transition", d === looksDisplay ? "bg-accent/20 text-accent ring-1 ring-accent/30" : "bg-white/[0.03] text-muted hover:bg-white/10 hover:text-fg")}
              >
                {t(`card.looks.onCover.${d}`)}
              </button>
            ))}
          </div>
        </div>
      )}
      {isCompact && (
        <div className="space-y-0.5 border-t border-line/60 pt-2">
          <button
            type="button"
            onClick={() => {
              setCropping(true);
              setMenuOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-fg/80 transition hover:bg-white/5 hover:text-fg"
          >
            <Icon name="crop" size={14} className="opacity-70" /> {t("card.cover.crop")}
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              if (current) removeLook(current.id);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-rose-300 transition hover:bg-rose-500/15"
          >
            <Icon name="trash-2" size={14} className="opacity-70" /> {many ? t("card.looks.removeThis") : t("card.cover.remove")}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className={cn("flex shrink-0 flex-col gap-1.5", column)}>
      <div
        ref={ref}
        className={cn("group relative overflow-hidden rounded-xl bg-black/20 select-none", frame, cropping && "cursor-crosshair ring-2 ring-accent")}
        onMouseLeave={() => {
          if (ref.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
        }}
        onClick={(e) => {
          if (!cropping) return setLightbox(Math.max(0, index));
          const r = ref.current!.getBoundingClientRect();
          const next = { x: Math.round(((e.clientX - r.left) / r.width) * 100), y: Math.round(((e.clientY - r.top) / r.height) * 100) };
          if (current) commit(looks.map((a) => (a.id === current.id ? { ...a, focus: next } : a)));
          setCropping(false);
        }}
      >
        <img
          src={displayUrl}
          alt={current ? lookName(current) : ""}
          ref={coverImg}
          onError={() => setBrokenUrl(displayUrl)}
          className="h-full w-full cursor-zoom-in object-cover transition-transform duration-300 hover:scale-[1.02]"
          style={{ objectPosition: `${fx}% ${fy}%` }}
          draggable={false}
        />

        {showSwitch && (
          <>
            <button
              type="button"
              aria-label={t("card.looks.prev")}
              onClick={(e) => {
                e.stopPropagation();
                step(-1);
              }}
              className="absolute top-1/2 left-1.5 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white/90 opacity-0 backdrop-blur-md transition group-hover:opacity-100 hover:scale-110 hover:bg-black/80 active:scale-95"
            >
              <Icon name="chevron-left" size={15} />
            </button>
            <button
              type="button"
              aria-label={t("card.looks.next")}
              onClick={(e) => {
                e.stopPropagation();
                step(1);
              }}
              className="absolute top-1/2 right-1.5 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white/90 opacity-0 backdrop-blur-md transition group-hover:opacity-100 hover:scale-110 hover:bg-black/80 active:scale-95"
            >
              <Icon name="chevron-right" size={15} />
            </button>
          </>
        )}

        {/* Dots fade out on hover so they don't clash with the toolbar. */}
        {many && looksDisplay === "dots" && !cropping && (
          <div className="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/10 bg-black/60 px-2 py-1 shadow-sm backdrop-blur-md transition-opacity duration-150 group-hover:pointer-events-none group-hover:opacity-0">
            {looks.map((a, i) => (
              <button
                key={a.id}
                type="button"
                aria-label={lookName(a, i)}
                onClick={(e) => {
                  e.stopPropagation();
                  setViewId(a.id);
                }}
                className={cn("h-1.5 rounded-full transition-all", i === index ? "w-4 bg-accent" : "w-1.5 bg-white/40 hover:bg-white/80")}
              />
            ))}
          </div>
        )}

        {banner && strip}

        {/* A named, non-primary look says which one you're looking at. */}
        {many && current && !current.isDefault && !cropping && (
          <span className="pointer-events-none absolute top-2 left-2 max-w-[70%] truncate rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur">{lookName(current)}</span>
        )}

        {cropping && (
          <>
            <div className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-75" style={{ left: `${fx}%`, top: `${fy}%` }}>
              <div className="h-6 w-6 animate-pulse rounded-full border-2 border-white bg-accent/40 shadow-lg ring-2 ring-black/50" />
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setCropping(false);
              }}
              className="absolute top-2 right-2 rounded-lg bg-black/70 px-2 py-0.5 text-xs text-white/90 backdrop-blur transition hover:bg-black/90 hover:text-white"
            >
              {t("common.cancel")}
            </button>
            <div className="absolute inset-x-0 bottom-0 bg-black/75 py-1.5 text-center text-xs font-medium text-white backdrop-blur-sm">{t("card.cover.cropHint")}</div>
          </>
        )}

        {!readOnly && !cropping && !manageOpen && (
          <div
            className={cn(
              "absolute flex max-w-[calc(100%-12px)] items-center gap-0.5 rounded-xl border border-white/10 bg-neutral-950/75 p-1 text-white shadow-xl backdrop-blur-md transition-all duration-150",
              isCompact ? "right-1.5 bottom-1.5" : TOOLBAR_POS[shape],
              "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100",
              menuOpen && "pointer-events-auto opacity-100",
            )}
            onClick={(e) => e.stopPropagation()}
          >
            <Tooltip content={t("card.looks.title")}>
              <button type="button" aria-label={t("card.looks.title")} className={cn(btn, "relative")} onClick={() => setManageOpen(true)}>
                <Icon name="layers" size={iconSize} />
                {many && <span className="absolute -top-0.5 -right-0.5 flex h-2.5 min-w-2.5 items-center justify-center rounded-full bg-accent px-0.5 text-[8px] leading-none font-bold text-white">{looks.length}</span>}
              </button>
            </Tooltip>
            <MediaPicker
              accept="image"
              seed={title}
              orientation={PICKER_ORIENTATION[shape]}
              onSelect={(m) => replaceCurrent(m.url)}
              trigger={
                <button type="button" aria-label={t("card.cover.change")} className={btn}>
                  <Icon name="image" size={iconSize} />
                </button>
              }
            />
            <Popover open={menuOpen} onOpenChange={setMenuOpen}>
              <Tooltip content={t("card.cover.settings")} open={menuOpen ? false : undefined}>
                <PopoverTrigger asChild>
                  <button type="button" aria-label={t("card.cover.settings")} className={btn}>
                    <Icon name={isCompact ? "ellipsis" : SHAPE_ICON[shape]} size={iconSize} />
                  </button>
                </PopoverTrigger>
              </Tooltip>
              <PopoverContent align="end" className="w-60 p-2">
                {settings}
              </PopoverContent>
            </Popover>
            {!isCompact && (
              <>
                <Tooltip content={t("card.cover.crop")}>
                  <button type="button" aria-label={t("card.cover.crop")} className={btn} onClick={() => setCropping(true)}>
                    <Icon name="crop" size={iconSize} />
                  </button>
                </Tooltip>
                <Tooltip content={many ? t("card.looks.removeThis") : t("card.cover.remove")}>
                  <button
                    type="button"
                    aria-label={many ? t("card.looks.removeThis") : t("card.cover.remove")}
                    className={cn(btn, "hover:bg-rose-500/25 hover:text-rose-200")}
                    onClick={() => current && removeLook(current.id)}
                  >
                    <Icon name="trash-2" size={iconSize} />
                  </button>
                </Tooltip>
              </>
            )}
          </div>
        )}
      </div>

      {!banner && strip}

      <Lightbox
        images={looks.map((a, i) => ({ url: a.url, label: lookName(a, i), alt: lookName(a, i) }))}
        index={lightbox}
        onIndexChange={(i) => {
          setLightbox(i);
          setViewId(looks[i]?.id ?? null);
        }}
        onClose={() => setLightbox(null)}
        actions={
          readOnly || !many
            ? undefined
            : (_im, i) =>
                looks[i] && !looks[i].isDefault ? (
                  <button type="button" onClick={() => commit(looks.map((a, n) => ({ ...a, isDefault: n === i })))} className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium text-black hover:bg-white/90">
                    <Icon name="star" size={12} /> {t("card.looks.makePrimary")}
                  </button>
                ) : (
                  <span className="flex items-center gap-1 text-xs text-amber-300">
                    <Icon name="star" size={12} /> {t("card.looks.primary")}
                  </span>
                )
        }
      />

      {!readOnly && (
        <LooksDialog
          open={manageOpen}
          onOpenChange={setManageOpen}
          looks={looks}
          rules={rules}
          shape={shape}
          title={title ?? ""}
          lookName={lookName}
          onLooks={(next) => commit(next)}
          onRules={(next) => commit(looks, next)}
          onAdd={addLooks}
          onRemove={removeLook}
        />
      )}
    </div>
  );
}
