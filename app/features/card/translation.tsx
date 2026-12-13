// Editor-side content translation: language switch, per-field status, "Translate" (copy the source
// fragment into its `@lang` twin) and the status bar. Field conventions: app/i18n/content.ts.
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import * as Y from "yjs";
import type { CollabHandle } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import { Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { langKey } from "~/i18n/content";
import { langBadge, languageName } from "~/i18n/languages";
import { useLocale, useT } from "~/i18n/react";
import { useContentLang } from "~/workspace/contentLang";

/** A fragment has real content (anything but one empty paragraph). */
export function fragmentHasContent(frag: Y.XmlFragment | null | undefined): boolean {
  if (!frag || frag.length === 0) return false;
  for (const child of frag.toArray()) {
    if (child instanceof Y.XmlText) {
      if (child.length > 0) return true;
    } else if (child instanceof Y.XmlElement) {
      if (child.nodeName !== "paragraph") return true;
      if (child.toArray().some((c) => (c instanceof Y.XmlText ? c.toString().trim().length > 0 : true))) return true;
    }
  }
  return false;
}

/** Re-render when a fragment changes; returns whether it has content. */
export function useFragmentFilled(collab: CollabHandle, field: string) {
  const frag = collab.ydoc.getXmlFragment(field);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    const h = () => bump();
    frag.observeDeep(h);
    return () => frag.unobserveDeep(h);
  }, [frag]);
  return fragmentHasContent(frag);
}

/** Copy the content of `from` into `to` (replacing it) — the start of a translation. */
export function copyFragment(collab: CollabHandle, from: string, to: string) {
  const src = collab.ydoc.getXmlFragment(from);
  const dst = collab.ydoc.getXmlFragment(to);
  collab.ydoc.transact(() => {
    if (dst.length) dst.delete(0, dst.length);
    dst.insert(0, src.toArray().map((n) => (n as Y.XmlElement | Y.XmlText).clone()));
  });
}

/** Content-language state for an editor (current language, field helpers). */
export function useEditorLang() {
  const cl = useContentLang();
  const locale = useLocale();
  const translating = cl.multi && !cl.isDefault;
  return {
    ...cl,
    translating,
    /** `title` → `title@id` when translating. */
    key: (base: string) => langKey(base, cl.lang, cl.defaultLang),
    name: (code: string) => languageName(code, locale),
  };
}

/** "EN · ID" segmented switch for the editor header (only when the world has several languages). */
export function ContentLangSwitch({ className }: { className?: string }) {
  const t = useT();
  const locale = useLocale();
  const { lang, setLang, enabled, multi, defaultLang } = useContentLang();
  if (!multi) return null;
  return (
    <div role="radiogroup" aria-label={t("content.switch.label")} className={cn("flex h-7 items-center rounded-lg border border-line/70 p-0.5 text-[11px] font-semibold", className)}>
      {enabled.map((l, i) => {
        const name = languageName(l, locale);
        return (
          <Tooltip key={l} content={l === defaultLang ? t("content.switch.default", { language: name }) : t("content.switch.writeIn", { language: name })}>
            <button
              role="radio"
              aria-checked={l === lang}
              aria-label={name}
              onClick={() => setLang(l)}
              className={cn("flex h-6 items-center rounded-md px-1.5 tracking-wide transition", l === lang ? "bg-accent/25 text-fg" : "text-muted hover:text-fg")}
            >
              {i > 0 && <span className="sr-only"> · </span>}
              {langBadge(l)}
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}

/** Greyed source text with a "Translate" button (untranslated block / note body). */
export function UntranslatedOverlay({ onTranslate, readOnly, children }: { onTranslate: () => void; readOnly?: boolean; children: React.ReactNode }) {
  const t = useT();
  const { lang, defaultLang, name } = useEditorLang();
  const [hover, setHover] = useState(false);
  return (
    <div className="group/untr relative" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="pointer-events-none opacity-45 select-none" aria-hidden>
        {children}
      </div>
      <div className={cn("mt-1 flex flex-wrap items-center gap-2 text-xs text-muted transition", hover ? "opacity-100" : "opacity-80")}>
        <span className="flex items-center gap-1">
          <Icon name="languages" size={12} /> {t("content.untranslated", { language: name(lang), source: name(defaultLang) })}
        </span>
        {!readOnly && (
          <Tooltip content={t("content.translateHint", { language: name(lang), source: name(defaultLang) })}>
            <button onClick={onTranslate} className="flex h-6 items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-2 font-medium text-fg hover:bg-accent/20">
              <Icon name="copy-plus" size={12} /> {t("content.translate")}
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  );
}

/** Slim bar at the top of an editor while writing in a translation language. */
export function TranslationBar({
  done,
  total,
  titleMissing,
  noteState,
  onTranslateAll,
  readOnly,
}: {
  done?: number;
  total?: number;
  titleMissing?: boolean;
  noteState?: boolean | null;
  onTranslateAll?: () => void;
  readOnly?: boolean;
}) {
  const t = useT();
  const { lang, defaultLang, name } = useEditorLang();
  const complete = total != null && done === total;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-accent/25 bg-accent/[0.06] px-3 py-2 text-xs">
      <Icon name="languages" size={14} className="text-accent" />
      <span className="font-medium">{t("content.bar.writingIn", { language: name(lang) })}</span>
      {total != null && total > 0 && (
        <span className={cn("rounded-full px-2 py-0.5", complete ? "bg-emerald-500/15 text-emerald-200" : "bg-white/10 text-fg/80")} data-testid="translation-status">
          {t("content.bar.blocks", { done: done ?? 0, count: total, language: name(lang) })}
        </span>
      )}
      {noteState != null && (
        <span className={cn("rounded-full px-2 py-0.5", noteState ? "bg-emerald-500/15 text-emerald-200" : "bg-white/10 text-fg/80")} data-testid="translation-status">
          {t("content.bar.note", { state: noteState ? t("content.bar.translated") : t("content.bar.notTranslated") })}
        </span>
      )}
      {titleMissing && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-200">{t("content.bar.titleMissing")}</span>}
      <span className="flex-1" />
      {onTranslateAll && !readOnly && total != null && done! < total && (
        <Tooltip content={t("content.bar.translateAllHint", { language: name(defaultLang) })}>
          <button onClick={onTranslateAll} className="flex h-6 items-center gap-1 rounded-md px-2 text-muted hover:bg-white/10 hover:text-fg">
            <Icon name="copy-plus" size={12} /> {t("content.bar.translateAll")}
          </button>
        </Tooltip>
      )}
      <Tooltip content={t("content.bar.shared")}>
        <Icon name="info" size={13} className="text-muted" />
      </Tooltip>
    </div>
  );
}

/** Document kinds whose panel header shows the EN · ID switch. */
export const TRANSLATABLE_PANEL_KINDS = new Set(["card", "note", "map", "timeline", "tree", "canvas", "dialogue"]);

/** Any element object (interfaces welcome): read through `rec()` so no index signature is required. */
type I18nItem = object;
type I18nRecord = { i18n?: Record<string, Record<string, unknown> | undefined> | null } & Record<string, unknown>;
const rec = (item: I18nItem | null | undefined) => item as I18nRecord | null | undefined;

/**
 * Structured editors (map pins/zones/labels/paths/rooms, timeline items, tree nodes, canvas nodes, dialogue lines):
 * read/write one text field of an element in the current content language. Translations live in the element's
 * `i18n` map: `{ id: { label: "…" } }` — see app/i18n/content.ts.
 *
 *   const et = useElementText();
 *   <input value={et.value(pin, "label")} placeholder={et.placeholder(pin, "label", t("…"))} lang={et.lang}
 *          onChange={(e) => pins.update(pin.id, et.patch(pin, "label", e.target.value))} />
 *   <span>{et.text(pin, "label")}</span>          // rendering on the canvas/map: translation or fallback
 */
export function useElementText() {
  const { lang, translating, defaultLang, enabled, multi, isDefault, setLang, name, key } = useEditorLang();
  return useMemo(() => {
    const tr = (item: I18nItem | null | undefined, field: string) => {
      const v = rec(item)?.i18n?.[lang]?.[field];
      return typeof v === "string" && v.trim() ? v : "";
    };
    const base = (item: I18nItem | null | undefined, field: string) => {
      const v = rec(item)?.[field];
      return typeof v === "string" ? v : "";
    };
    return {
      lang,
      translating,
      defaultLang,
      enabled,
      multi,
      isDefault,
      setLang,
      name,
      key,
      /** Text to DISPLAY in the current content language (falls back to the default language). */
      text: (item: I18nItem | null | undefined, field: string) => (translating && tr(item, field)) || base(item, field),
      /** Value for an input: the translation while translating ('' if none), else the default-language text. */
      value: (item: I18nItem | null | undefined, field: string) => (translating ? tr(item, field) : base(item, field)),
      /** Placeholder for an input: the default-language text while translating. */
      placeholder: (item: I18nItem | null | undefined, field: string, fallback = "") => (translating ? base(item, field) || fallback : fallback),
      /** The field has default-language text but no translation yet (show a hint / greyed text). */
      missing: (item: I18nItem | null | undefined, field: string) => translating && !!base(item, field).trim() && !tr(item, field),
      /** Patch for `collection.update(id, patch)`: writes `field`, or `i18n[lang][field]` while translating. */
      patch: (item: I18nItem, field: string, value: string): Record<string, unknown> => {
        if (!translating) return { [field]: value };
        const cur = { ...(rec(item)?.i18n ?? {}) };
        const next: Record<string, unknown> = { ...(cur[lang] ?? {}), [field]: value };
        if (!value) delete next[field];
        return { i18n: { ...cur, [lang]: next } };
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, translating, defaultLang, enabled.join(","), multi]);
}

/** Muted "EN · original text" line under an input while translating an element field. */
export function SourceHint({ text, className }: { text?: string | null; className?: string }) {
  const { translating, defaultLang } = useEditorLang();
  if (!translating || !text?.trim()) return null;
  return (
    <p className={cn("mt-0.5 truncate text-[11px] text-muted", className)}>
      <span className="font-semibold tracking-wide">{langBadge(defaultLang)}</span> · {text}
    </p>
  );
}

/** Stable callback that starts a translation of `field` from its source. */
export function useStartTranslation(collab: CollabHandle) {
  const { lang, defaultLang } = useContentLang();
  return useCallback((baseField: string) => copyFragment(collab, baseField, langKey(baseField, lang, defaultLang)), [collab, lang, defaultLang]);
}
