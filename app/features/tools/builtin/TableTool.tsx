// Table tool — typed columns, sorting, filtering, random roll and CSV import/export.
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useYMapValue } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import { NumberInput } from "~/components/ui/NumberInput";
import { DropdownContent, DropdownItem, DropdownLabel, DropdownMenu, DropdownSeparator, DropdownTrigger, Tooltip } from "~/components/ui/Overlay";
import { Select } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import { newId } from "~/lib/ids";
import { useWorkspace } from "~/workspace/context";
import type { DocEditorProps } from "~/workspace/editor-types";
import { CardPicker } from "../cards";

type ColType = "text" | "number" | "check" | "select" | "card";
interface Column {
  id: string;
  name: string;
  type: ColType;
  options?: string[];
}
interface Row {
  id: string;
  cells: Record<string, any>;
}

const TYPE_META: Record<ColType, { label: string; icon: string }> = {
  text: { label: "Text", icon: "type" },
  number: { label: "Number", icon: "hash" },
  check: { label: "Checkbox", icon: "square-check" },
  select: { label: "Select", icon: "list" },
  card: { label: "Card link", icon: "link" },
};

const DEFAULT_COLUMNS: Column[] = [
  { id: "c-name", name: "Name", type: "text" },
  { id: "c-notes", name: "Notes", type: "text" },
];

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const csvCell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export default function TableTool({ doc, collab, readOnly = false, embedded }: DocEditorProps) {
  const ws = useWorkspace();
  const [columns, setColumns] = useYMapValue<Column[]>(collab.data, "columns", DEFAULT_COLUMNS);
  const [rows, setRows] = useYMapValue<Row[]>(collab.data, "rows", []);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ col: string; dir: 1 | -1 } | null>(null);
  const [rolled, setRolled] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const display = (r: Row, c: Column) => {
    const v = r.cells[c.id];
    if (c.type === "card") return (v && ws.docById.get(v)?.title) || "";
    if (c.type === "check") return v ? "✓" : "";
    return v == null ? "" : String(v);
  };

  const shown = useMemo(() => {
    let list = rows;
    if (q.trim()) {
      const s = q.toLowerCase();
      list = list.filter((r) => columns.some((c) => display(r, c).toLowerCase().includes(s)));
    }
    if (sort) {
      const col = columns.find((c) => c.id === sort.col);
      if (col)
        list = [...list].sort((a, b) => {
          const va = col.type === "number" ? Number(a.cells[col.id] ?? 0) : display(a, col).toLowerCase();
          const vb = col.type === "number" ? Number(b.cells[col.id] ?? 0) : display(b, col).toLowerCase();
          return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir;
        });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, columns, q, sort, ws.docById]);

  // Read the latest Yjs value at call time so back-to-back edits never overwrite each other.
  const curRows = () => (collab.data.get("rows") as Row[] | undefined) ?? [];
  const curCols = () => (collab.data.get("columns") as Column[] | undefined) ?? DEFAULT_COLUMNS;
  const setCell = (rowId: string, colId: string, v: unknown) => setRows(curRows().map((r) => (r.id === rowId ? { ...r, cells: { ...r.cells, [colId]: v } } : r)));
  const addRow = () => setRows([...curRows(), { id: newId(), cells: {} }]);
  const removeRow = (id: string) => setRows(curRows().filter((r) => r.id !== id));
  const addColumn = (type: ColType) => setColumns([...curCols(), { id: newId(), name: TYPE_META[type].label, type, options: type === "select" ? ["Option A", "Option B"] : undefined }]);
  const updateColumn = (id: string, patch: Partial<Column>) => setColumns(curCols().map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const removeColumn = (id: string) =>
    collab.ydoc.transact(() => {
      setColumns(curCols().filter((c) => c.id !== id));
      setRows(
        curRows().map((r) => {
          const { [id]: _drop, ...cells } = r.cells;
          return { ...r, cells };
        }),
      );
    });

  const roll = () => {
    if (!shown.length) return;
    const r = shown[Math.floor(Math.random() * shown.length)];
    setRolled(r.id);
    toast(`🎲 ${display(r, columns[0]) || "Row"}`, { description: columns.slice(1, 3).map((c) => display(r, c)).filter(Boolean).join(" · ") || undefined });
    setTimeout(() => setRolled((x) => (x === r.id ? null : x)), 2500);
  };

  const exportCsv = () => {
    const lines = [columns.map((c) => csvCell(c.name)).join(","), ...rows.map((r) => columns.map((c) => csvCell(display(r, c))).join(","))];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${doc.title || "table"}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importCsv = async (file: File) => {
    const data = parseCsv(await file.text());
    if (!data.length) return toast.error("That CSV looks empty");
    const [head, ...body] = data;
    const cols: Column[] = head.map((name) => ({ id: newId(), name: name.trim() || "Column", type: "text" }));
    body.forEach((r) => cols.forEach((c, i) => {
      if (c.type === "text" && r[i] !== undefined && r[i] !== "" && body.every((x) => x[i] === undefined || x[i] === "" || !Number.isNaN(Number(x[i])))) c.type = "number";
    }));
    const newRows: Row[] = body.map((r) => ({ id: newId(), cells: Object.fromEntries(cols.map((c, i) => [c.id, c.type === "number" && r[i] !== "" ? Number(r[i]) : (r[i] ?? "")])) }));
    collab.ydoc.transact(() => {
      setColumns(cols);
      setRows(newRows);
    });
    toast.success(`Imported ${newRows.length} rows`);
  };

  return (
    <div className="flex h-full flex-col">
      {!embedded && (
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line/60 px-2">
          <label className="flex h-8 w-56 items-center gap-2 rounded-lg border border-line bg-white/[0.04] px-2.5">
            <Icon name="search" size={13} className="text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter rows" className="h-full min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted" />
          </label>
          <Tooltip content="Pick a random row (from the filtered rows)">
            <button onClick={roll} disabled={!shown.length} className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs hover:bg-white/10 disabled:opacity-40">
              <Icon name="dices" size={14} /> Roll
            </button>
          </Tooltip>
          <div className="flex-1" />
          <span className="text-[11px] text-muted">
            {shown.length}
            {shown.length !== rows.length ? ` of ${rows.length}` : ""} rows
          </span>
          <DropdownMenu>
            <DropdownTrigger asChild>
              <button aria-label="Table options" className="grid h-8 w-8 place-items-center rounded-lg text-fg/70 hover:bg-white/10">
                <Icon name="ellipsis" size={15} />
              </button>
            </DropdownTrigger>
            <DropdownContent align="end" className="w-48">
              <DropdownItem icon="download" onSelect={exportCsv}>
                Export CSV
              </DropdownItem>
              {!readOnly && (
                <DropdownItem icon="upload" onSelect={() => fileRef.current?.click()}>
                  Import CSV (replaces)
                </DropdownItem>
              )}
            </DropdownContent>
          </DropdownMenu>
          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files?.[0] && void importCsv(e.target.files[0])} />
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto scrollbar-thin">
        <table className="w-full min-w-max border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-[rgba(16,13,24,0.95)]">
            <tr>
              {columns.map((c) => (
                <th key={c.id} className="group min-w-36 border-b border-line px-1 py-1 text-left font-medium">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setSort((s) => (s?.col !== c.id ? { col: c.id, dir: 1 } : s.dir === 1 ? { col: c.id, dir: -1 } : null))}
                      className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-xs hover:bg-white/5"
                    >
                      <Icon name={TYPE_META[c.type].icon} size={12} className="text-muted" />
                      <span className="truncate">{c.name}</span>
                      {sort?.col === c.id && <Icon name={sort.dir === 1 ? "arrow-up" : "arrow-down"} size={11} className="text-accent" />}
                    </button>
                    {!readOnly && <ColumnMenu column={c} onChange={(p) => updateColumn(c.id, p)} onRemove={columns.length > 1 ? () => removeColumn(c.id) : undefined} />}
                  </div>
                </th>
              ))}
              {!readOnly && (
                <th className="w-10 border-b border-line">
                  <DropdownMenu>
                    <DropdownTrigger asChild>
                      <button aria-label="Add column" className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg">
                        <Icon name="plus" size={14} />
                      </button>
                    </DropdownTrigger>
                    <DropdownContent align="end">
                      <DropdownLabel>New column</DropdownLabel>
                      {(Object.keys(TYPE_META) as ColType[]).map((t) => (
                        <DropdownItem key={t} icon={TYPE_META[t].icon} onSelect={() => addColumn(t)}>
                          {TYPE_META[t].label}
                        </DropdownItem>
                      ))}
                    </DropdownContent>
                  </DropdownMenu>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className={cn("group transition-colors", rolled === r.id ? "bg-accent/15" : "hover:bg-white/[0.03]")}>
                {columns.map((c) => (
                  <td key={c.id} className="border-b border-line/50 px-1 py-0.5 align-middle">
                    <Cell column={c} value={r.cells[c.id]} readOnly={readOnly} onChange={(v) => setCell(r.id, c.id, v)} />
                  </td>
                ))}
                {!readOnly && (
                  <td className="border-b border-line/50 text-center">
                    <button aria-label="Delete row" onClick={() => setRows(rows.filter((x) => x.id !== r.id))} className="text-muted/0 group-hover:text-muted hover:!text-rose-300">
                      <Icon name="trash-2" size={13} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!readOnly && (
          <button onClick={addRow} className="m-2 flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-muted hover:bg-white/5 hover:text-fg">
            <Icon name="plus" size={13} /> New row
          </button>
        )}
        {rows.length === 0 && readOnly && <p className="p-6 text-center text-sm text-muted">This table is empty.</p>}
      </div>
    </div>
  );
}

function ColumnMenu({ column, onChange, onRemove }: { column: Column; onChange: (p: Partial<Column>) => void; onRemove?: () => void }) {
  const [name, setName] = useState(column.name);
  const [opts, setOpts] = useState((column.options ?? []).join(", "));
  return (
    <DropdownMenu onOpenChange={(o) => o && (setName(column.name), setOpts((column.options ?? []).join(", ")))}>
      <DropdownTrigger asChild>
        <button aria-label="Column options" className="grid h-6 w-6 place-items-center rounded-md text-muted opacity-0 group-hover:opacity-100 hover:bg-white/10 data-[state=open]:opacity-100">
          <Icon name="chevron-down" size={12} />
        </button>
      </DropdownTrigger>
      <DropdownContent align="end" className="w-56" onKeyDown={(e) => e.stopPropagation()}>
        <div className="p-1.5">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && onChange({ name: name.trim() })}
            onKeyDown={(e) => e.key === "Enter" && name.trim() && onChange({ name: name.trim() })}
            className="h-8 w-full rounded-lg border border-line bg-white/5 px-2 text-sm outline-none focus:border-accent/60"
          />
          {column.type === "select" && (
            <input
              value={opts}
              onChange={(e) => setOpts(e.target.value)}
              onBlur={() => onChange({ options: opts.split(",").map((s) => s.trim()).filter(Boolean) })}
              placeholder="Options, comma separated"
              className="mt-1.5 h-8 w-full rounded-lg border border-line bg-white/5 px-2 text-xs outline-none focus:border-accent/60"
            />
          )}
        </div>
        <DropdownSeparator />
        <DropdownLabel>Type</DropdownLabel>
        {(Object.keys(TYPE_META) as ColType[]).map((t) => (
          <DropdownItem key={t} icon={column.type === t ? "check" : TYPE_META[t].icon} onSelect={() => onChange({ type: t, options: t === "select" ? (column.options ?? ["Option A", "Option B"]) : column.options })}>
            {TYPE_META[t].label}
          </DropdownItem>
        ))}
        {onRemove && (
          <>
            <DropdownSeparator />
            <DropdownItem icon="trash-2" danger onSelect={onRemove}>
              Delete column
            </DropdownItem>
          </>
        )}
      </DropdownContent>
    </DropdownMenu>
  );
}

function Cell({ column, value, readOnly, onChange }: { column: Column; value: any; readOnly: boolean; onChange: (v: unknown) => void }) {
  const ws = useWorkspace();
  const base = "h-8 w-full rounded-md bg-transparent px-2 text-sm outline-none hover:bg-white/[0.04] focus:bg-white/[0.07] disabled:hover:bg-transparent";
  switch (column.type) {
    case "number":
      return <NumberInput value={value ?? ""} disabled={readOnly} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} className={cn(base, "text-right font-mono tabular-nums")} />;
    case "check":
      return (
        <button
          role="checkbox"
          aria-checked={!!value}
          aria-label={column.name}
          disabled={readOnly}
          onClick={() => onChange(!value)}
          className={cn("mx-2 grid h-4 w-4 place-items-center rounded border", value ? "border-accent bg-accent text-neutral-900" : "border-white/30")}
        >
          {value && <Icon name="check" size={11} />}
        </button>
      );
    case "select":
      return (
        <Select value={value ?? ""} disabled={readOnly} onChange={(e) => onChange(e.target.value || null)} className={cn(base, "border-transparent")} aria-label={column.name}>
          <option value="">—</option>
          {(column.options ?? []).map((o) => (
            <option key={o}>{o}</option>
          ))}
        </Select>
      );
    case "card": {
      const card = value ? ws.docById.get(value) : undefined;
      const chip = (
        <span className={cn("inline-flex h-7 max-w-full items-center gap-1 rounded-md px-2 text-xs", card ? "bg-accent/15" : "text-muted")}>
          {card ? card.title : readOnly ? "" : "Link card"}
        </span>
      );
      return readOnly ? (
        chip
      ) : (
        <CardPicker onSelect={(c) => onChange(c.id)} onClear={card ? () => onChange(null) : undefined} trigger={<button className="px-1 text-left">{chip}</button>} />
      );
    }
    default:
      return <input value={value ?? ""} disabled={readOnly} onChange={(e) => onChange(e.target.value)} className={base} />;
  }
}
