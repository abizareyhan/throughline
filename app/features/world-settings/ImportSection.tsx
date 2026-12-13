// World settings → Import (BETA): pick a source or drop files → server parses → review table → import.
import { Fragment, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input, Select } from "~/components/ui/Input";
import { cn } from "~/components/ui/cn";
import type { MessageKey } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { Checkbox, SectionHeader } from "./shared";

interface Item {
  key: string;
  path: string;
  title: string;
  kind: "card" | "note";
  typeId: string | null;
  guessedFrom: "frontmatter" | "folder" | "template" | "keyword" | null;
  include: boolean;
  markdown: string;
  aliases: string[];
  properties: Array<{ name: string; value: string | string[] }>;
  coverUrl: string | null;
  words: number;
  excerpt: string;
}

const SOURCES = [
  { key: "obsidian", name: "Obsidian", icon: "gem", hint: "worldSettings.import.hint.obsidian", accept: ".zip,.md,.markdown" },
  { key: "notion", name: "Notion", icon: "notebook", hint: "worldSettings.import.hint.notion", accept: ".zip,.md" },
  { key: "gdocs", name: "Google Docs", icon: "file-text", hint: "worldSettings.import.hint.gdocs", accept: ".docx,.md,.txt" },
  { key: "worldanvil", name: "World Anvil", icon: "globe", hint: "worldSettings.import.hint.worldanvil", accept: ".json,.zip" },
  { key: "word", name: "Microsoft Word", icon: "file-type", hint: "worldSettings.import.hint.word", accept: ".docx" },
  { key: "manuscript", name: "Manuscript", icon: "book-open", hint: "worldSettings.import.hint.manuscript", accept: ".docx,.md,.txt" },
] as const;
const ALL_ACCEPT = ".zip,.md,.markdown,.txt,.docx,.json,.html,.htm";

const GUESS_LABEL: Record<string, MessageKey> = {
  frontmatter: "worldSettings.import.guess.frontmatter",
  folder: "worldSettings.import.guess.folder",
  template: "worldSettings.import.guess.template",
  keyword: "worldSettings.import.guess.keyword",
};

type Result = { created: number; ids: string[]; skipped: number; error?: string };

/** Restore a throughline.json / Export .zip into this world as a copy (translations included). */
function RestoreBackup() {
  const ws = useWorkspace();
  const t = useT();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function restore(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("intent", "restore");
      form.append("file", file);
      const res = await ws.api<{ documents: number; warnings: string[] }>("import", { form });
      toast.success(t("worldPanel.restore.done", { count: res.documents }), { description: res.warnings.join(" ") || undefined });
      ws.revalidate();
    } catch {
      /* toast shown by ws.api */
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-5 flex items-center gap-3 rounded-xl border border-line bg-white/[0.025] p-3">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/8">
        <Icon name="archive-restore" size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{t("worldPanel.restore.title")}</div>
        <div className="text-[11px] leading-snug text-muted">{t("worldPanel.restore.description")}</div>
      </div>
      <Button size="sm" variant="panel" disabled={busy} onClick={() => ref.current?.click()}>
        <Icon name={busy ? "loader-circle" : "upload"} size={13} className={busy ? "animate-spin" : undefined} /> {busy ? t("worldPanel.restore.restoring") : t("worldPanel.restore.button")}
      </Button>
      <input
        ref={ref}
        type="file"
        hidden
        accept=".json,.zip"
        onChange={(e) => {
          void restore(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function ImportSection() {
  const ws = useWorkspace();
  const t = useT();
  const navigate = useNavigate();
  const [source, setSource] = useState("auto");
  const [accept, setAccept] = useState(ALL_ACCEPT);
  const [phase, setPhase] = useState<"pick" | "parsing" | "review" | "importing" | "done">("pick");
  const [items, setItems] = useState<Item[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [drag, setDrag] = useState(false);
  const [q, setQ] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const roots = ws.types.filter((t) => !t.parentId);
  const typeOptions = (
    <>
      <option value="card:">{t("worldSettings.import.cardNoType")}</option>
      {roots.map((r) => (
        <Fragment key={r.id}>
          <option value={`card:${r.id}`}>{r.name}</option>
          {ws.types
            .filter((s) => s.parentId === r.id)
            .map((s) => (
              <option key={s.id} value={`card:${s.id}`}>
                {"   "}
                {r.name} › {s.name}
              </option>
            ))}
        </Fragment>
      ))}
      <option value="note">{t("worldSettings.import.noteNotCard")}</option>
    </>
  );
  const encode = (i: Pick<Item, "kind" | "typeId">) => (i.kind === "note" ? "note" : `card:${i.typeId ?? ""}`);
  const decode = (v: string): Pick<Item, "kind" | "typeId"> => (v === "note" ? { kind: "note", typeId: null } : { kind: "card", typeId: v.slice(5) || null });

  const ql = q.trim().toLowerCase();
  const visible = useMemo(() => items.filter((i) => !ql || i.title.toLowerCase().includes(ql) || i.path.toLowerCase().includes(ql)), [items, ql]);
  const included = items.filter((i) => i.include);
  const allVisibleOn = visible.length > 0 && visible.every((i) => i.include);

  const update = (key: string, p: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...p } : i)));

  function pick(src: (typeof SOURCES)[number] | null) {
    setSource(src?.key ?? "auto");
    setAccept(src?.accept ?? ALL_ACCEPT);
    requestAnimationFrame(() => fileRef.current?.click());
  }

  async function parse(files: FileList | File[] | null) {
    const list = Array.from(files ?? []);
    if (!list.length) return;
    setPhase("parsing");
    try {
      const form = new FormData();
      form.append("intent", "parse");
      form.append("source", source);
      for (const f of list) form.append("file", f);
      const res = await ws.api<{ items: Item[]; warnings: string[] }>("import", { form });
      setItems(res.items);
      setWarnings(res.warnings);
      setQ("");
      setPhase("review");
    } catch {
      setPhase("pick");
    }
  }

  async function commit() {
    setPhase("importing");
    try {
      const res = await ws.api<Result>("import", {
        body: {
          intent: "commit",
          items: included.map(({ title, kind, typeId, markdown, aliases, properties, coverUrl }) => ({ title, kind, typeId, markdown, aliases, properties, coverUrl })),
        },
      });
      setResult(res);
      setPhase("done");
      ws.revalidate();
    } catch {
      setPhase("review");
    }
  }

  function reset() {
    setItems([]);
    setWarnings([]);
    setResult(null);
    setSource("auto");
    setPhase("pick");
  }

  if (!ws.canEdit)
    return (
      <div>
        <SectionHeader title={t("worldSettings.import.title")} badge="BETA" />
        <p className="text-sm text-muted">{t("worldSettings.import.viewerOnly")}</p>
      </div>
    );

  if (phase === "parsing" || phase === "importing")
    return (
      <div className="grid h-full place-items-center">
        <div className="flex flex-col items-center gap-3 text-sm text-muted">
          <Icon name="loader-circle" size={22} className="animate-spin" />
          {phase === "parsing" ? t("worldSettings.import.reading") : t("worldSettings.import.creating", { count: included.length })}
        </div>
      </div>
    );

  if (phase === "done" && result)
    return (
      <div className="grid h-full place-items-center">
        <div className="flex max-w-sm flex-col items-center text-center">
          <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-emerald-400/15 text-emerald-300">
            <Icon name="check" size={22} />
          </span>
          <div className="font-heading text-lg">{t("worldSettings.import.imported", { count: result.created })}</div>
          {result.error ? (
            <p className="mt-2 rounded-lg border border-amber-400/30 bg-amber-400/5 p-2 text-xs text-amber-200">
              {t("worldSettings.import.stoppedEarly", { error: result.error, count: result.skipped })}
            </p>
          ) : (
            <p className="mt-1 text-xs text-muted">{t("worldSettings.import.linksConnected")}</p>
          )}
          <div className="mt-4 flex gap-2">
            {result.ids[0] && (
              <Button size="sm" variant="primary" onClick={() => navigate(ws.docHref(result.ids[0]))}>
                {t("worldSettings.import.openFirst")}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={reset}>
              {t("worldSettings.import.importMore")}
            </Button>
          </div>
        </div>
      </div>
    );

  if (phase === "review")
    return (
      <div className="flex h-full flex-col">
        <SectionHeader
          title={t("worldSettings.import.reviewTitle")}
          badge="BETA"
          description={t("worldSettings.import.reviewDesc", { count: items.length })}
          actions={
            <Button size="sm" variant="ghost" onClick={reset}>
              {t("worldSettings.import.startOver")}
            </Button>
          }
        />
        {warnings.length > 0 && (
          <details className="mb-3 rounded-lg border border-amber-400/25 bg-amber-400/5 px-3 py-2 text-xs text-amber-200">
            <summary className="cursor-pointer">
              {t("worldSettings.import.warnings", { count: warnings.length })}
            </summary>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
              {warnings.slice(0, 30).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </details>
        )}
        <div className="mb-2 flex items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-muted">
            <Checkbox checked={allVisibleOn} onChange={(on) => setItems((list) => list.map((i) => (visible.includes(i) ? { ...i, include: on } : i)))} />
            {t("common.all")}
          </label>
          <div className="relative w-48">
            <Icon name="search" size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("worldSettings.import.filterPlaceholder")} className="h-7 pl-8 text-xs" aria-label={t("worldSettings.import.filterDocs")} />
          </div>
          <div className="flex-1" />
          <Select
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              const t = decode(e.target.value);
              setItems((list) => list.map((i) => (i.include && visible.includes(i) ? { ...i, ...t, guessedFrom: null } : i)));
            }}
            className="h-7 w-48 text-xs"
            aria-label={t("worldSettings.import.setType")}
          >
            <option value="">{t("worldSettings.import.setTypePlaceholder")}</option>
            {typeOptions}
          </Select>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-line scrollbar-thin">
          <table className="w-full text-xs">
            <thead className="sticky top-0 z-10 bg-surface text-left text-muted">
              <tr>
                <th className="w-8 px-2 py-1.5" />
                <th className="px-2 py-1.5 font-medium">{t("worldSettings.import.colTitle")}</th>
                <th className="w-52 px-2 py-1.5 font-medium">{t("worldSettings.import.colBecomes")}</th>
                <th className="w-14 px-2 py-1.5 text-right font-medium">{t("worldSettings.import.colWords")}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((i) => (
                <tr key={i.key} className={cn("border-t border-line align-top", !i.include && "opacity-45")}>
                  <td className="px-2 py-2">
                    <Checkbox checked={i.include} onChange={(include) => update(i.key, { include })} aria-label={t("worldSettings.import.include", { title: i.title })} />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      value={i.title}
                      onChange={(e) => update(i.key, { title: e.target.value })}
                      className="w-full rounded bg-transparent px-1 -ml-1 text-[13px] outline-none hover:bg-white/5 focus:bg-white/5"
                      aria-label={t("worldSettings.import.colTitle")}
                    />
                    <div className="truncate text-[10px] text-muted">
                      {i.path}
                      {i.excerpt ? ` — ${i.excerpt}` : ""}
                    </div>
                  </td>
                  <td className="px-2 py-1.5">
                    <Select value={encode(i)} onChange={(e) => update(i.key, { ...decode(e.target.value), guessedFrom: null })} className="h-7 text-xs" aria-label={t("worldSettings.import.type")}>
                      {typeOptions}
                    </Select>
                    {i.guessedFrom && GUESS_LABEL[i.guessedFrom] && <div className="mt-0.5 text-[10px] text-muted">{t(GUESS_LABEL[i.guessedFrom])}</div>}
                  </td>
                  <td className="px-2 py-2 text-right text-muted tabular-nums">{t.number(i.words)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs text-muted">{t("worldSettings.import.selectedOf", { included: included.length, total: items.length })}</span>
          <div className="flex-1" />
          <Button size="sm" variant="primary" disabled={!included.length} onClick={commit}>
            <Icon name="file-down" size={13} /> {t("worldSettings.import.importCount", { count: included.length })}
          </Button>
        </div>
      </div>
    );

  return (
    <div>
      <SectionHeader
        title={t("worldSettings.import.title")}
        badge="BETA"
        description={t("worldSettings.import.description")}
      />
      <div className="grid grid-cols-3 gap-2">
        {SOURCES.map((s) => (
          <button
            key={s.key}
            onClick={() => pick(s)}
            className="flex flex-col items-start gap-1.5 rounded-xl border border-line bg-white/[0.025] p-3 text-left transition hover:border-accent/40 hover:bg-white/5"
          >
            <span className="mb-0.5 grid h-8 w-8 place-items-center rounded-lg bg-white/8">
              <Icon name={s.icon} size={16} />
            </span>
            <span className="text-sm font-medium">{t.dyn(`worldSettings.import.name.${s.key}`, undefined, s.name)}</span>
            <span className="text-[11px] leading-snug text-muted">{t(s.hint)}</span>
          </button>
        ))}
      </div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          setSource("auto");
          parse(e.dataTransfer.files);
        }}
        className={cn("mt-4 flex flex-col items-center rounded-xl border border-dashed p-7 text-center transition", drag ? "border-accent bg-accent/5" : "border-line")}
      >
        <Icon name="upload" size={20} className="mb-2 text-muted" />
        <div className="text-sm">{t("worldSettings.import.drop")}</div>
        <div className="mt-0.5 text-xs text-muted">{t("worldSettings.import.formats")}</div>
        <Button size="sm" variant="panel" className="mt-3" onClick={() => pick(null)}>
          <Icon name="upload" size={13} /> {t("common.upload")}
        </Button>
      </div>
      <ul className="mt-4 space-y-1 text-[11px] text-muted">
        <li>• {t.rich("worldSettings.import.tipLinks", { wikilinks: <span className="font-mono">[[wikilinks]]</span> })}</li>
        <li>• {t.rich("worldSettings.import.tipHeadings", { h1: <span className="font-mono">#</span>, h2: <span className="font-mono">##</span> })}</li>
        <li>• {t("worldSettings.import.tipTypes")}</li>
      </ul>
      <RestoreBackup />
      <input
        ref={fileRef}
        type="file"
        multiple
        hidden
        accept={accept}
        onChange={(e) => {
          parse(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
