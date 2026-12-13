// Media picker popover (Gallery · Upload · Photos · Avatars). Owned by the settings agent — keep these
// props stable: { trigger, onSelect, accept, align }. Optional: seed (avatar seed, e.g. the card title),
// query (prefilled photo search), orientation (preferred photo shape).
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { resizeImageFile } from "~/lib/image-resize.client";
import type { MediaSource } from "~/lib/media-source";
import { useWorkspace } from "~/workspace/context";
import { AvatarPicker, LicenseChip, PhotoSearch } from "./StockPicker";

export interface PickedMedia {
  id: string;
  url: string;
  mime: string;
  filename: string;
}

interface MediaRow extends PickedMedia {
  tags: string[];
  bundled: boolean;
  source?: MediaSource | null;
}

type Tab = "gallery" | "upload" | "photos" | "avatars";
const TABS: Array<{ id: Tab; label: string; icon: string; images?: boolean }> = [
  { id: "gallery", label: "Gallery", icon: "layout-grid" },
  { id: "upload", label: "Upload", icon: "upload" },
  { id: "photos", label: "Photos", icon: "camera", images: true },
  { id: "avatars", label: "Avatars", icon: "smile", images: true },
];

const ACCEPT_ATTR: Record<string, string | undefined> = {
  image: "image/*",
  audio: "audio/*",
  video: "video/*",
  any: undefined,
};

/** Upload files to the world's media library, one after another (the server takes one file per request). */
export async function uploadMedia(worldId: string, files: File[]): Promise<PickedMedia[]> {
  const done: PickedMedia[] = [];
  for (const file of files) {
    const form = new FormData();
    form.append("file", await resizeImageFile(file));
    const res = await fetch(`/api/worlds/${worldId}/media`, { method: "POST", body: form });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error ?? "Upload failed");
    done.push({ id: json.id, url: json.url, mime: json.mime, filename: json.filename });
  }
  return done;
}

export function MediaPicker({
  trigger,
  onSelect,
  accept = "image",
  align = "end",
  seed,
  query,
  orientation,
  onSelectMany,
}: {
  trigger: React.ReactNode;
  onSelect?: (m: PickedMedia) => void;
  /** Pick several: library items toggle, uploads take every file, and the batch arrives here. */
  onSelectMany?: (m: PickedMedia[]) => void;
  accept?: "image" | "audio" | "video" | "any";
  align?: "start" | "center" | "end";
  /** Avatar seed (usually the card title). */
  seed?: string;
  /** Prefilled photo search. */
  query?: string;
  orientation?: "portrait" | "landscape" | "square";
}) {
  const ws = useWorkspace();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("gallery");
  const tabs = TABS.filter((t) => !t.images || accept === "image" || accept === "any");
  const wide = tab === "photos" || tab === "avatars";
  const [scope, setScope] = useState<"all" | "uploads" | "library">("all");
  const [items, setItems] = useState<MediaRow[] | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const multiple = !!onSelectMany;
  const [picked, setPicked] = useState<PickedMedia[]>([]);

  const load = useCallback(() => {
    fetch(`/api/worlds/${ws.world.id}/media`)
      .then((r) => r.json())
      .then((d) => setItems(d.media ?? []))
      .catch(() => setItems([]));
  }, [ws.world.id]);

  useEffect(() => {
    if (open) load();
    else setPicked([]);
  }, [open, load]);

  const ql = q.trim().toLowerCase();
  const matches = (m: MediaRow) =>
    (accept === "any" || m.mime.startsWith(accept)) &&
    (scope === "all" || (scope === "library" ? m.bundled : !m.bundled)) &&
    (!ql || m.filename.toLowerCase().includes(ql) || m.tags.some((t) => t.toLowerCase().includes(ql)));
  const shown = items?.filter(matches) ?? [];

  const pick = (m: PickedMedia) => {
    const one = { id: m.id, url: m.url, mime: m.mime, filename: m.filename };
    if (onSelectMany) onSelectMany([one]);
    else onSelect?.(one);
    setOpen(false);
  };
  const toggle = (m: PickedMedia) =>
    setPicked((p) => (p.some((x) => x.id === m.id) ? p.filter((x) => x.id !== m.id) : [...p, { id: m.id, url: m.url, mime: m.mime, filename: m.filename }]));

  async function upload(files: FileList | null) {
    const list = Array.from(files ?? []);
    if (!list.length) return;
    if (!ws.canEdit) {
      toast.error("Viewers can't upload files");
      return;
    }
    const wrong = list.find((f) => accept !== "any" && !f.type.startsWith(accept));
    if (wrong) {
      toast.error(`${wrong.name} isn't ${accept === "audio" ? "an audio file" : `a${accept === "image" ? "n" : ""} ${accept}`}`);
      return;
    }
    setBusy(true);
    try {
      const done = await uploadMedia(ws.world.id, multiple ? list : list.slice(0, 1));
      if (multiple) {
        onSelectMany!(done);
        setOpen(false);
      } else pick(done[0]);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const dropProps = {
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return;
      e.preventDefault();
      setDragOver(true);
    },
    onDragLeave: () => setDragOver(false),
    onDrop: (e: React.DragEvent) => {
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      setDragOver(false);
      upload(e.dataTransfer.files);
    },
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align={align}
        collisionPadding={8}
        className={cn("max-h-[var(--radix-popover-content-available-height,80vh)] overflow-y-auto p-2 scrollbar-thin", wide ? "w-[min(94vw,440px)]" : "w-[348px]")}
        {...dropProps}
      >
        <div className="mb-2 flex items-center gap-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn("flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs", tab === t.id ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}
            >
              <Icon name={t.icon} size={13} />
              {t.label}
            </button>
          ))}
          {tab === "gallery" && (
            <div className="ml-auto flex gap-0.5 rounded-md bg-white/5 p-0.5">
              {(["all", "uploads", "library"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setScope(s)}
                  className={cn("h-5 rounded px-1.5 text-[10px] capitalize", scope === s ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
        {tab === "gallery" ? (
          <div className="relative">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search media…" className="mb-2 h-8 text-xs" aria-label="Search media" />
            <div className="grid max-h-72 grid-cols-3 gap-1.5 overflow-y-auto scrollbar-thin">
              {items === null && <div className="col-span-3 py-6 text-center text-xs text-muted">Loading…</div>}
              {shown.map((m) => (
                <button
                  key={m.id}
                  onClick={() => (multiple ? toggle(m) : pick(m))}
                  aria-pressed={multiple ? picked.some((x) => x.id === m.id) : undefined}
                  className={cn("group relative aspect-square overflow-hidden rounded-lg bg-white/5 ring-accent hover:ring-2", picked.some((x) => x.id === m.id) && "ring-2")}
                  aria-label={m.filename}
                >
                  {multiple && picked.some((x) => x.id === m.id) && (
                    <span className="absolute top-1 right-1 z-10 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-[var(--tl-on-accent,#0b0b10)]">
                      {picked.findIndex((x) => x.id === m.id) + 1}
                    </span>
                  )}
                  {m.mime.startsWith("image") ? (
                    <img src={m.url} alt="" className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <div className="grid h-full place-items-center text-muted">
                      <Icon name={m.mime.startsWith("audio") ? "music" : m.mime.startsWith("video") ? "film" : "file"} size={20} />
                    </div>
                  )}
                  <span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1 py-0.5 text-[9px] text-white/90 opacity-0 transition group-hover:opacity-100">{m.filename}</span>
                  {m.source && <LicenseChip license={m.source.license} className="absolute top-1 left-1 opacity-0 transition group-hover:opacity-100" />}
                </button>
              ))}
              {items && !shown.length && (
                <button onClick={() => setTab("upload")} className="col-span-3 py-6 text-center text-xs text-muted hover:text-fg">
                  {items.length ? "Nothing matches — upload something new?" : "No media yet — upload something."}
                </button>
              )}
            </div>
            {dragOver && (
              <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-lg border-2 border-dashed border-accent bg-black/50 text-xs text-white">Drop to upload</div>
            )}
            {multiple && picked.length > 0 && (
              <div className="sticky bottom-0 mt-2 flex items-center justify-between gap-2 rounded-lg bg-surface/95 p-1.5 backdrop-blur">
                <button onClick={() => setPicked([])} className="px-1.5 text-xs text-muted hover:text-fg">
                  Clear
                </button>
                <button
                  onClick={() => {
                    onSelectMany!(picked);
                    setOpen(false);
                  }}
                  className="h-7 rounded-md bg-accent px-3 text-xs font-medium text-[var(--tl-on-accent,#0b0b10)] hover:opacity-90"
                >
                  Add {picked.length} {picked.length === 1 ? "image" : "images"}
                </button>
              </div>
            )}
          </div>
        ) : tab === "photos" ? (
          <PhotoSearch initialQuery={query ?? ""} orientation={orientation ?? ""} onImported={pick} />
        ) : tab === "avatars" ? (
          <AvatarPicker seed={seed} onImported={pick} />
        ) : (
          <button
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className={cn(
              "grid h-40 w-full place-items-center rounded-xl border border-dashed text-sm text-muted transition hover:bg-white/5",
              dragOver ? "border-accent bg-accent/5" : "border-line",
            )}
          >
            <span className="flex flex-col items-center gap-2">
              <Icon name={busy ? "loader-circle" : "upload"} size={20} className={busy ? "animate-spin" : undefined} />
              {busy ? "Uploading…" : multiple ? "Drop files or click to upload" : "Drop a file or click to upload"}
              <span className="text-[10px] text-muted/80">Up to 25 MB</span>
            </span>
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          hidden
          accept={ACCEPT_ATTR[accept]}
          multiple={multiple}
          onChange={(e) => {
            upload(e.target.files);
            e.target.value = "";
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
