// Dictionary — a conlang lexicon: words, pronunciation, parts of speech, senses, examples, derivations,
// and a letter map that transliterates into a custom script.
import { useMemo, useState } from "react";
import { useYMapValue } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import { Select } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import { newId } from "~/lib/ids";
import { useWorkspace } from "~/workspace/context";
import type { DocEditorProps } from "~/workspace/editor-types";
import { CardPicker } from "../cards";

interface Sense {
  id: string;
  gloss: string;
  example: string;
  translation: string;
}
interface Entry {
  id: string;
  word: string;
  pronunciation: string;
  pos: string;
  senses: Sense[];
  etymology: string;
  derivedFrom: string | null;
  cardId?: string | null;
  tags?: string[];
}
interface ScriptMap {
  name: string;
  map: Array<{ id: string; from: string; to: string }>;
}
interface Language {
  name: string;
  notes: string;
}

const POS = ["noun", "verb", "adjective", "adverb", "pronoun", "particle", "affix", "numeral", "conjunction", "interjection", "phrase"];

export function transliterate(text: string, map: ScriptMap["map"]) {
  if (!map.length) return text;
  const keys = [...map].filter((m) => m.from).sort((a, b) => b.from.length - a.from.length);
  let out = "";
  let i = 0;
  const lower = text.toLowerCase();
  while (i < text.length) {
    const hit = keys.find((k) => lower.startsWith(k.from.toLowerCase(), i));
    if (hit) {
      out += hit.to;
      i += hit.from.length;
    } else {
      out += text[i];
      i++;
    }
  }
  return out;
}

function sample(): { language: Language; entries: Entry[]; script: ScriptMap } {
  const s = (gloss: string, example = "", translation = ""): Sense => ({ id: newId(), gloss, example, translation });
  const tel: Entry = { id: newId(), word: "tel", pronunciation: "/tɛl/", pos: "noun", senses: [s("river", "Tel oskra vei.", "The river runs warm."), s("a path that moves; a journey")], etymology: "", derivedFrom: null };
  const osk: Entry = { id: newId(), word: "osk", pronunciation: "/ɔsk/", pos: "noun", senses: [s("ember, coal"), s("the last warmth of anything")], etymology: "", derivedFrom: null };
  return {
    language: { name: "Veshari", notes: "The river-tongue of the lowland ferrymen. Stress falls on the first syllable." },
    script: {
      name: "Reed script",
      map: [
        ["a", "ᗅ"], ["e", "ᕮ"], ["i", "ᓰ"], ["o", "ᓍ"], ["u", "ᑌ"], ["k", "ᛕ"], ["l", "ᒪ"], ["m", "ᗰ"], ["r", "ᖇ"], ["s", "ᔕ"], ["t", "ᑎ"], ["v", "ᐯ"], ["sh", "ᔑ"],
      ].map(([from, to]) => ({ id: newId(), from, to })),
    },
    entries: [
      tel,
      osk,
      { id: newId(), word: "telan", pronunciation: "/ˈtɛ.lan/", pos: "verb", senses: [s("to travel, to go by water", "Mi telan ka maru.", "I travel toward home.")], etymology: "tel + -an (verbal suffix)", derivedFrom: tel.id },
      { id: newId(), word: "oskir", pronunciation: "/ˈɔs.kiɾ/", pos: "adjective", senses: [s("warm-hearted, kind"), s("(of weather) mild after cold")], etymology: "osk + -ir (having the quality of)", derivedFrom: osk.id },
      { id: newId(), word: "maru", pronunciation: "/ˈma.ɾu/", pos: "noun", senses: [s("shelter, home", "Maru es oskir.", "The home is warm.")], etymology: "", derivedFrom: null },
      { id: newId(), word: "vei", pronunciation: "/vɛi̯/", pos: "interjection", senses: [s("listen!; used to open a story")], etymology: "", derivedFrom: null },
    ],
  };
}

export default function DictionaryTool({ collab, readOnly = false, embedded }: DocEditorProps) {
  const ws = useWorkspace();
  const [language, setLanguage] = useYMapValue<Language>(collab.data, "language", { name: "", notes: "" });
  const [entries, setEntries] = useYMapValue<Entry[]>(collab.data, "entries", []);
  const [script, setScript] = useYMapValue<ScriptMap>(collab.data, "script", { name: "Script", map: [] });
  const [tab, setTab] = useState<"lexicon" | "script" | "browse">(embedded || readOnly ? "browse" : "lexicon");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"alpha" | "root">("alpha");
  const [sel, setSel] = useState<string | null>(null);
  const [tryText, setTryText] = useState("tel oskir");

  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const sorted = useMemo(() => {
    const alpha = [...entries].sort((a, b) => a.word.localeCompare(b.word));
    if (sort === "alpha") return alpha;
    const roots = alpha.filter((e) => !e.derivedFrom || !byId.has(e.derivedFrom));
    const out: Array<Entry & { depth: number }> = [];
    const walk = (e: Entry, depth: number, seen: Set<string>) => {
      if (seen.has(e.id)) return;
      seen.add(e.id);
      out.push({ ...e, depth });
      alpha.filter((c) => c.derivedFrom === e.id).forEach((c) => walk(c, depth + 1, seen));
    };
    const seen = new Set<string>();
    roots.forEach((r) => walk(r, 0, seen));
    alpha.forEach((e) => !seen.has(e.id) && out.push({ ...e, depth: 0 }));
    return out;
  }, [entries, sort, byId]);
  const filtered = sorted.filter(
    (e) => !q || e.word.toLowerCase().includes(q.toLowerCase()) || e.senses.some((s) => s.gloss.toLowerCase().includes(q.toLowerCase())),
  );
  const current = sel ? byId.get(sel) : undefined;

  // Always derive from the latest Yjs value so rapid edits don't clobber each other.
  const cur = () => (collab.data.get("entries") as Entry[] | undefined) ?? [];
  const update = (id: string, patch: Partial<Entry>) => setEntries(cur().map((e) => (e.id === id ? { ...e, ...patch } : e)));
  const add = () => {
    const e: Entry = { id: newId(), word: q.trim() || "", pronunciation: "", pos: "noun", senses: [{ id: newId(), gloss: "", example: "", translation: "" }], etymology: "", derivedFrom: null };
    setEntries([...cur(), e]);
    setSel(e.id);
    setQ("");
    setTab("lexicon");
  };
  const remove = (id: string) => {
    setEntries(cur().filter((e) => e.id !== id).map((e) => (e.derivedFrom === id ? { ...e, derivedFrom: null } : e)));
    setSel(null);
  };
  const loadSample = () => {
    const s = sample();
    collab.ydoc.transact(() => {
      setLanguage(s.language);
      setScript(s.script);
      setEntries(s.entries);
    });
  };

  const scriptOf = (w: string) => (script.map.length ? transliterate(w, script.map) : "");

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line/60 px-2">
        <Icon name="languages" size={15} className="ml-1 text-accent" />
        <input
          value={language.name}
          disabled={readOnly}
          onChange={(e) => setLanguage({ ...language, name: e.target.value })}
          placeholder="Language name"
          className="h-8 w-40 rounded-lg bg-transparent px-2 font-heading text-sm font-semibold outline-none hover:bg-white/5 focus:bg-white/5"
        />
        <span className="text-[11px] text-muted">
          {entries.length} word{entries.length === 1 ? "" : "s"}
        </span>
        <div className="flex-1" />
        {(
          [
            ["lexicon", "Lexicon", "list"],
            ["script", "Script", "pen-tool"],
            ["browse", "Browse", "book-open"],
          ] as const
        )
          .filter(([k]) => !readOnly || k !== "lexicon")
          .map(([k, label, icon]) => (
            <button key={k} onClick={() => setTab(k)} className={cn("flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium", tab === k ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}>
              <Icon name={icon} size={13} /> {label}
            </button>
          ))}
      </div>

      {entries.length === 0 && tab !== "script" ? (
        <div className="grid flex-1 place-items-center p-6 text-center">
          <div>
            <Icon name="book-a" size={26} className="mx-auto text-accent" />
            <p className="mt-3 text-sm">{readOnly ? "This lexicon is empty." : "Start your lexicon with a first word."}</p>
            {!readOnly && (
              <div className="mt-4 flex justify-center gap-2">
                <button onClick={add} className="h-8 rounded-lg bg-white px-3 text-xs font-medium text-neutral-900 hover:bg-white/90">
                  Add a word
                </button>
                <button onClick={loadSample} className="h-8 rounded-lg border border-line px-3 text-xs hover:bg-white/10">
                  Load a sample language
                </button>
              </div>
            )}
          </div>
        </div>
      ) : tab === "lexicon" ? (
        <div className="flex min-h-0 flex-1">
          <div className="flex w-64 shrink-0 flex-col border-r border-line/60">
            <div className="flex gap-1 p-2">
              <label className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-line bg-white/[0.04] px-2">
                <Icon name="search" size={13} className="text-muted" />
                <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !filtered.length && add()} placeholder="Find or add a word" className="h-full min-w-0 flex-1 bg-transparent text-xs outline-none" />
              </label>
              <button aria-label="Add word" onClick={add} className="grid h-8 w-8 place-items-center rounded-lg bg-white/10 hover:bg-white/20">
                <Icon name="plus" size={14} />
              </button>
            </div>
            <div className="flex gap-1 px-2 pb-1 text-[11px]">
              {(["alpha", "root"] as const).map((s) => (
                <button key={s} onClick={() => setSort(s)} className={cn("rounded-md px-2 py-0.5", sort === s ? "bg-white/10 text-fg" : "text-muted hover:text-fg")}>
                  {s === "alpha" ? "A–Z" : "By root"}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-2 scrollbar-thin">
              {filtered.map((e) => (
                <button
                  key={e.id}
                  onClick={() => setSel(e.id)}
                  className={cn("flex w-full items-baseline gap-2 rounded-lg px-2 py-1.5 text-left", sel === e.id ? "bg-accent/15" : "hover:bg-white/5")}
                  style={{ paddingLeft: 8 + ("depth" in e ? (e as { depth: number }).depth * 14 : 0) }}
                >
                  {"depth" in e && (e as { depth: number }).depth > 0 && <span className="text-muted/60">↳</span>}
                  <span className="truncate text-sm font-medium">{e.word || <span className="text-muted italic">new word</span>}</span>
                  <span className="truncate text-[11px] text-muted">{e.senses[0]?.gloss}</span>
                </button>
              ))}
              {q && !filtered.length && (
                <button onClick={add} className="w-full rounded-lg px-2 py-2 text-left text-xs text-muted hover:bg-white/5">
                  Add “{q}” as a new word ↵
                </button>
              )}
            </div>
          </div>
          <div className="min-w-0 flex-1 overflow-y-auto scrollbar-thin">
            {current ? (
              <EntryEditor
                entry={current}
                entries={entries}
                scriptForm={scriptOf(current.word)}
                onChange={(p) => update(current.id, p)}
                onRemove={() => remove(current.id)}
                onOpen={setSel}
                cardTitle={current.cardId ? ws.docById.get(current.cardId)?.title : undefined}
              />
            ) : (
              <div className="grid h-full place-items-center text-sm text-muted">Select a word, or add a new one.</div>
            )}
          </div>
        </div>
      ) : tab === "script" ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-5 scrollbar-thin">
          <div className="mx-auto max-w-2xl space-y-5">
            <div>
              <label className="mb-1 block text-[10px] font-medium tracking-wide text-muted uppercase">Script name</label>
              <input
                value={script.name}
                disabled={readOnly}
                onChange={(e) => setScript({ ...script, name: e.target.value })}
                className="h-8 w-64 rounded-lg border border-line bg-white/5 px-2.5 text-sm outline-none focus:border-accent/60"
              />
            </div>
            <div className="rounded-xl border border-line bg-white/[0.03] p-3">
              <div className="mb-2 text-[10px] font-medium tracking-wide text-muted uppercase">Try it</div>
              <input value={tryText} onChange={(e) => setTryText(e.target.value)} className="h-9 w-full rounded-lg border border-line bg-white/5 px-3 text-sm outline-none focus:border-accent/60" />
              <div className="mt-3 min-h-10 text-3xl tracking-wide break-words">{transliterate(tryText, script.map) || <span className="text-sm text-muted">Add letters below.</span>}</div>
            </div>
            <div>
              <div className="mb-2 flex items-center">
                <span className="text-[10px] font-medium tracking-wide text-muted uppercase">Letter map</span>
                <span className="ml-2 text-[11px] text-muted">Longer sequences win (e.g. “sh” before “s”). Paste any Unicode glyphs.</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {script.map.map((m, i) => (
                  <div key={m.id} className="flex items-center gap-1.5 rounded-lg border border-line bg-white/[0.03] px-2 py-1">
                    <input
                      value={m.from}
                      disabled={readOnly}
                      aria-label="Latin letters"
                      onChange={(e) => setScript({ ...script, map: script.map.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)) })}
                      className="h-7 w-12 rounded bg-white/5 text-center font-mono text-sm outline-none"
                    />
                    <Icon name="arrow-right" size={12} className="text-muted" />
                    <input
                      value={m.to}
                      disabled={readOnly}
                      aria-label="Script glyph"
                      onChange={(e) => setScript({ ...script, map: script.map.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)) })}
                      className="h-7 min-w-0 flex-1 rounded bg-white/5 text-center text-lg outline-none"
                    />
                    {!readOnly && (
                      <button aria-label="Remove letter" onClick={() => setScript({ ...script, map: script.map.filter((_, j) => j !== i) })} className="text-muted hover:text-rose-300">
                        <Icon name="x" size={12} />
                      </button>
                    )}
                  </div>
                ))}
                {!readOnly && (
                  <button onClick={() => setScript({ ...script, map: [...script.map, { id: newId(), from: "", to: "" }] })} className="flex h-9 items-center justify-center gap-1 rounded-lg border border-dashed border-line text-xs text-muted hover:text-fg">
                    <Icon name="plus" size={12} /> Letter
                  </button>
                )}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-medium tracking-wide text-muted uppercase">Notes on the language</label>
              <textarea
                value={language.notes}
                disabled={readOnly}
                onChange={(e) => setLanguage({ ...language, notes: e.target.value })}
                rows={4}
                className="w-full rounded-lg border border-line bg-white/5 p-2.5 text-sm outline-none focus:border-accent/60"
              />
            </div>
          </div>
        </div>
      ) : (
        <Browse entries={entries} byId={byId} scriptOf={scriptOf} language={language} onOpen={readOnly ? undefined : (id) => (setSel(id), setTab("lexicon"))} />
      )}
    </div>
  );
}

function EntryEditor({
  entry,
  entries,
  scriptForm,
  cardTitle,
  onChange,
  onRemove,
  onOpen,
}: {
  entry: Entry;
  entries: Entry[];
  scriptForm: string;
  cardTitle?: string;
  onChange: (p: Partial<Entry>) => void;
  onRemove: () => void;
  onOpen: (id: string) => void;
}) {
  const derived = entries.filter((e) => e.derivedFrom === entry.id);
  const field = "h-8 rounded-lg border border-line bg-white/5 px-2.5 text-sm outline-none focus:border-accent/60";
  return (
    <div className="mx-auto max-w-2xl space-y-4 p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <input autoFocus={!entry.word} value={entry.word} onChange={(e) => onChange({ word: e.target.value })} placeholder="word" className="w-full bg-transparent font-display text-3xl outline-none placeholder:text-muted/40" />
          {scriptForm && <div className="mt-1 text-2xl tracking-wide text-accent">{scriptForm}</div>}
        </div>
        <button aria-label="Delete word" onClick={onRemove} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-rose-500/10 hover:text-rose-300">
          <Icon name="trash-2" size={15} />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="mb-1 block text-[10px] font-medium tracking-wide text-muted uppercase">Pronunciation</span>
          <input value={entry.pronunciation} onChange={(e) => onChange({ pronunciation: e.target.value })} placeholder="/…/" className={cn(field, "w-full font-mono")} />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-medium tracking-wide text-muted uppercase">Part of speech</span>
          <Select value={entry.pos} onChange={(e) => onChange({ pos: e.target.value })} className={cn(field, "w-full")}>
            {POS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </label>
      </div>

      <div>
        <div className="mb-1.5 text-[10px] font-medium tracking-wide text-muted uppercase">Senses</div>
        <ol className="space-y-2">
          {entry.senses.map((s, i) => (
            <li key={s.id} className="flex gap-2 rounded-xl border border-line bg-white/[0.03] p-2.5">
              <span className="pt-1.5 font-mono text-xs text-accent">{i + 1}.</span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <input value={s.gloss} onChange={(e) => onChange({ senses: entry.senses.map((x) => (x.id === s.id ? { ...x, gloss: e.target.value } : x)) })} placeholder="Meaning" className={cn(field, "w-full")} />
                <div className="grid gap-1.5 sm:grid-cols-2">
                  <input value={s.example} onChange={(e) => onChange({ senses: entry.senses.map((x) => (x.id === s.id ? { ...x, example: e.target.value } : x)) })} placeholder="Example sentence" className={cn(field, "w-full italic")} />
                  <input value={s.translation} onChange={(e) => onChange({ senses: entry.senses.map((x) => (x.id === s.id ? { ...x, translation: e.target.value } : x)) })} placeholder="Translation" className={cn(field, "w-full")} />
                </div>
              </div>
              {entry.senses.length > 1 && (
                <button aria-label="Remove sense" onClick={() => onChange({ senses: entry.senses.filter((x) => x.id !== s.id) })} className="self-start pt-1.5 text-muted hover:text-rose-300">
                  <Icon name="x" size={13} />
                </button>
              )}
            </li>
          ))}
        </ol>
        <button onClick={() => onChange({ senses: [...entry.senses, { id: newId(), gloss: "", example: "", translation: "" }] })} className="mt-1.5 flex h-7 items-center gap-1 rounded-md px-2 text-xs text-muted hover:bg-white/10 hover:text-fg">
          <Icon name="plus" size={12} /> Sense
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[10px] font-medium tracking-wide text-muted uppercase">Derived from</span>
          <Select value={entry.derivedFrom ?? ""} onChange={(e) => onChange({ derivedFrom: e.target.value || null })} className={cn(field, "w-full")}>
            <option value="">— a root word —</option>
            {entries
              .filter((e) => e.id !== entry.id)
              .sort((a, b) => a.word.localeCompare(b.word))
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.word}
                </option>
              ))}
          </Select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-medium tracking-wide text-muted uppercase">Etymology</span>
          <input value={entry.etymology} onChange={(e) => onChange({ etymology: e.target.value })} placeholder="root + suffix…" className={cn(field, "w-full")} />
        </label>
      </div>

      {derived.length > 0 && (
        <div className="text-xs text-muted">
          Derived words:{" "}
          {derived.map((d, i) => (
            <span key={d.id}>
              {i > 0 && ", "}
              <button onClick={() => onOpen(d.id)} className="text-accent hover:underline">
                {d.word}
              </button>
            </span>
          ))}
        </div>
      )}

      <CardPicker
        title="Link a card"
        onSelect={(c) => onChange({ cardId: c.id })}
        onClear={entry.cardId ? () => onChange({ cardId: null }) : undefined}
        trigger={
          <button className="flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-line px-2.5 text-xs text-muted hover:text-fg">
            <Icon name="link" size={12} /> {cardTitle ? `Linked to ${cardTitle}` : "Link to a card (concept, place, person)"}
          </button>
        }
      />
    </div>
  );
}

function Browse({
  entries,
  byId,
  scriptOf,
  language,
  onOpen,
}: {
  entries: Entry[];
  byId: Map<string, Entry>;
  scriptOf: (w: string) => string;
  language: Language;
  onOpen?: (id: string) => void;
}) {
  const groups = useMemo(() => {
    const m = new Map<string, Entry[]>();
    for (const e of [...entries].sort((a, b) => a.word.localeCompare(b.word))) {
      const k = (e.word[0] ?? "#").toUpperCase();
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return [...m.entries()];
  }, [entries]);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
      <div className="mx-auto max-w-2xl px-6 py-6">
        {language.name && <h2 className="font-display text-3xl">{language.name}</h2>}
        {language.notes && <p className="mt-1 text-sm text-muted">{language.notes}</p>}
        <div className="sticky top-0 z-10 -mx-2 mt-4 flex flex-wrap gap-0.5 bg-[rgba(16,13,24,0.9)] px-2 py-1.5 backdrop-blur">
          {groups.map(([k]) => (
            <a key={k} href={`#lex-${k}`} className="rounded px-1.5 font-mono text-xs text-muted hover:bg-white/10 hover:text-fg">
              {k}
            </a>
          ))}
        </div>
        {groups.map(([k, list]) => (
          <section key={k} id={`lex-${k}`} className="mt-5">
            <h3 className="border-b border-line pb-1 font-display text-xl text-accent">{k}</h3>
            <div className="mt-2 space-y-3">
              {list.map((e) => {
                const parent = e.derivedFrom ? byId.get(e.derivedFrom) : undefined;
                return (
                  <article key={e.id} className="text-sm leading-relaxed">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <button onClick={() => onOpen?.(e.id)} className={cn("font-display text-lg font-semibold", onOpen && "hover:text-accent")}>
                        {e.word}
                      </button>
                      {scriptOf(e.word) && <span className="text-lg text-accent/90">{scriptOf(e.word)}</span>}
                      {e.pronunciation && <span className="font-mono text-xs text-muted">{e.pronunciation}</span>}
                      <span className="text-xs text-muted italic">{e.pos}</span>
                    </div>
                    <ol className="mt-0.5 list-decimal space-y-0.5 pl-6">
                      {e.senses.filter((s) => s.gloss).map((s) => (
                        <li key={s.id}>
                          {s.gloss}
                          {s.example && (
                            <span className="text-muted">
                              {" "}
                              — <em>{s.example}</em>
                              {s.translation && ` “${s.translation}”`}
                            </span>
                          )}
                        </li>
                      ))}
                    </ol>
                    {(parent || e.etymology) && (
                      <p className="mt-0.5 text-xs text-muted">
                        {parent ? (
                          <>
                            From <span className="font-medium text-fg/80">{parent.word}</span>
                            {e.etymology && `; ${e.etymology}`}
                          </>
                        ) : (
                          e.etymology
                        )}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
