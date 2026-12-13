import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import type { TypeSummary } from "~/lib/types";
import { matchScore, useFolderDefaultType, useRankedTypes, useTypeCrumb } from "./cardCreation";
import { useWorkspace } from "./context";

/** Where a pending new card will land. `typeId` pre-selects a type (used by the per-type groups). */
export interface NewCardTarget {
  folderId?: string | null;
  parentId?: string | null;
  typeId?: string | null;
}

/** How many types to show at once before the list scrolls. */
const MAX_VISIBLE = 7;

/**
 * The inline "new card" row: name and type on one line, in the tree, where the card will appear.
 *
 * Type the name and press Enter — the type is already resolved from the folder. Press `#` (or
 * click the chip) to choose a different one; the list is ranked, so the one you want is usually
 * first. Escape cancels. Nothing here opens a dialog.
 */
export function NewCardRow({
  target,
  depth,
  onDone,
}: {
  target: NewCardTarget;
  depth: number;
  onDone: () => void;
}) {
  const ws = useWorkspace();
  const t = useT();
  const rankedTypes = useRankedTypes();
  const folderDefault = useFolderDefaultType();
  const crumb = useTypeCrumb();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const ranked = useMemo(() => rankedTypes(target.folderId), [rankedTypes, target.folderId]);
  const initialType = target.typeId ? ws.typeById.get(target.typeId) : folderDefault(target.folderId).type;

  // Fall back to the best-ranked type rather than opening a picker: the chip says what it is and
  // `#` changes it, so every entry point lands you straight on the name.
  const [typeId, setTypeId] = useState<string | null>(initialType?.id ?? ranked[0]?.id ?? null);
  const [name, setName] = useState("");
  /** Non-null while choosing a type: the text after `#`. */
  const [typeQuery, setTypeQuery] = useState<string | null>(initialType ?? ranked[0] ? null : "");
  const [cursor, setCursor] = useState(0);
  /** How many cards this run has made — shown so a long run doesn't feel like nothing happened. */
  const [made, setMade] = useState(0);

  const type = typeId ? ws.typeById.get(typeId) : null;
  const picking = typeQuery !== null;
  // Best match first; ties keep the ranked order, so an empty query is still "most likely first".
  const matches = useMemo(() => {
    if (!picking) return [];
    return ranked
      .map((t, i) => ({ t, i, score: Math.max(matchScore(t.name, typeQuery), matchScore(crumb(t), typeQuery)) }))
      .filter((m) => m.score > 0)
      .sort((a, b) => b.score - a.score || a.i - b.i)
      .map((m) => m.t);
  }, [picking, ranked, typeQuery, crumb]);

  // Whatever opened this row (a + button, a context-menu item) takes focus back once it settles,
  // so ignore blur until the dust clears rather than closing the row out from under the user.
  const settled = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    inputRef.current?.focus();
    const id = setTimeout(() => (settled.current = true), 300);
    return () => {
      // Navigating away discards the draft — a pending blur must not write a card behind it.
      alive.current = false;
      clearTimeout(id);
    };
  }, []);
  useEffect(() => setCursor(0), [typeQuery]);

  // Keep the highlighted type in view as you arrow through a long list.
  useLayoutEffect(() => {
    listRef.current?.querySelector<HTMLElement>("[data-active='true']")?.scrollIntoView({ block: "nearest" });
  }, [cursor, matches.length]);

  const chooseType = (t: TypeSummary) => {
    setTypeId(t.id);
    setTypeQuery(null);
    inputRef.current?.focus();
  };

  /**
   * Enter creates and leaves the row open with the same type, so a run of cards is just
   * name-Enter-name-Enter. Escape (or clicking away) ends the run.
   */
  /**
   * The field clears the instant you hit Enter and the card is written in the background, so a
   * fast run never drops a keystroke waiting on the network. A failed write puts the name back.
   */
  const submit = ({ keepOpen = true } = {}) => {
    const title = name.trim();
    if (!title || !typeId) return;
    setName("");
    setMade((n) => n + 1);
    const done = ws
      .createDoc("card", { typeId, title, folderId: target.folderId ?? null, parentId: target.parentId ?? null, open: false })
      .catch(() => {
        // ws.api has already surfaced the error; don't also lose what was typed.
        setMade((n) => Math.max(0, n - 1));
        setName((cur) => cur || title);
      });
    if (keepOpen) inputRef.current?.focus();
    else void done.then(onDone, onDone);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      // While picking, Escape backs out to the name — it doesn't throw the row away. If nothing
      // matched, the `#` was meant literally ("Chapter #3"), so hand the text back untouched.
      if (picking && typeId) {
        if (!matches.length) setName((n) => `${n}#${typeQuery}`);
        setTypeQuery(null);
      } else onDone();
      return;
    }
    if (picking) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (matches.length) setCursor((c) => (c + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        if (matches[cursor]) chooseType(matches[cursor]);
        return;
      }
      if (e.key === "Backspace" && !typeQuery) {
        // Backspacing past the `#` returns to the name, keeping the type you had.
        e.preventDefault();
        if (typeId) setTypeQuery(null);
        return;
      }
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div style={{ paddingLeft: 6 + depth * 14 }} className="relative pr-1.5">
      <div
        className="flex h-7 items-center gap-2 rounded-lg bg-white/[0.06] pr-1 ring-1 ring-accent/40"
      >
        <button
          type="button"
          aria-label={t("workspace.newCardRow.changeType")}
          onClick={() => {
            setTypeQuery(picking ? null : "");
            inputRef.current?.focus();
          }}
          className={cn(
            "flex h-5 shrink-0 items-center gap-1 rounded-md px-1 text-[11px] transition hover:bg-white/10",
            picking && "bg-white/10",
          )}
          style={{ color: type?.color }}
        >
          <Icon name={type?.icon ?? "square-stack"} size={13} />
          <span className="max-w-24 truncate">{type?.name ?? t("workspace.newCardRow.pickType")}</span>
          <Icon name="chevron-down" size={10} className="opacity-60" />
        </button>

        <input
          ref={inputRef}
          value={picking ? typeQuery : name}
          onChange={(e) => {
            const v = e.target.value;
            if (picking) return setTypeQuery(v);
            // A `#` (typed, pasted or arriving all at once) splits the field into name and type
            // filter. A name that really wants a `#` gets it back by pressing Escape.
            const hash = v.lastIndexOf("#");
            if (hash >= 0) {
              setName(v.slice(0, hash));
              setTypeQuery(v.slice(hash + 1));
              return;
            }
            setName(v);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => {
            // A click inside the type list blurs the input; let that land first.
            setTimeout(() => {
              if (!alive.current) return;
              if (listRef.current?.contains(document.activeElement)) return;
              if (!settled.current) return inputRef.current?.focus();
              // Clicking away commits what you typed, the way the sidebar's inline rename does.
              if (name.trim()) submit({ keepOpen: false });
              else onDone();
            }, 120);
          }}
          placeholder={
            picking
              ? t("workspace.newCardRow.searchTypes")
              : type
                ? t("workspace.newCardRow.namePlaceholder", { type: type.name })
                : t("workspace.newCardRow.namePlaceholderGeneric")
          }
          className="min-w-0 flex-1 bg-transparent text-[13px] text-fg outline-none placeholder:text-muted"
        />

        {!picking && (name.trim() ? <span className="shrink-0 pr-0.5 text-[10px] text-muted">↵</span> : made > 0 ? <span className="shrink-0 pr-0.5 text-[10px] text-muted">{t("workspace.newCardRow.made", { count: made })}</span> : null)}
      </div>

      {picking && (
        <div
          ref={listRef}
          className="panel-raised absolute z-30 mt-1 max-h-56 w-[min(260px,100%)] overflow-y-auto rounded-xl p-1 shadow-xl scrollbar-thin"
          style={{ maxHeight: MAX_VISIBLE * 32 + 8 }}
        >
          {matches.map((m, i) => (
            <button
              key={m.id}
              type="button"
              data-active={i === cursor}
              onMouseEnter={() => setCursor(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => chooseType(m)}
              className={cn(
                "flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-[13px]",
                i === cursor ? "bg-white/10 text-fg" : "text-fg/80",
              )}
            >
              <Icon name={m.icon} size={14} style={{ color: m.color }} className="shrink-0" />
              <span className="flex-1 truncate">{crumb(m)}</span>
              {i === 0 && !typeQuery && <span className="shrink-0 text-[10px] text-muted">{t("workspace.newCardRow.suggested")}</span>}
            </button>
          ))}
          {!matches.length && <div className="px-2 py-3 text-center text-xs leading-snug text-muted">{t("workspace.newCardRow.noMatchKeepTyping")}</div>}
        </div>
      )}
    </div>
  );
}
