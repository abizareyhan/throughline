// World settings → Media: gallery with filters, drag & drop upload, storage usage, preview/rename/tag/delete.
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input, Label } from "~/components/ui/Input";
import { Dialog, DialogContent } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { resizeImageFile } from "~/lib/image-resize.client";
import type { MediaSource } from "~/lib/media-source";
import { useWorkspace } from "~/workspace/context";
import { ConfirmDialog, EmptyState, SectionHeader, Segmented, TagInput, copyText, formatBytes, formatDate, useApiData } from "./shared";
import { AvatarPicker, LicenseChip, PhotoSearch, SourceDetails } from "./StockPicker";

export interface MediaItem {
  id: string;
  url: string;
  mime: string;
  filename: string;
  size: number;
  width: number | null;
  height: number | null;
  tags: string[];
  bundled: boolean;
  createdAt: string;
  /** Imported stock photo / generated avatar: author + licence. */
  source?: MediaSource | null;
}

const KINDS = [
  { value: "all", label: "All" },
  { value: "image", label: "Images" },
  { value: "audio", label: "Audio" },
  { value: "video", label: "Video" },
  { value: "other", label: "Files" },
] as const;
type Kind = (typeof KINDS)[number]["value"];

const kindOf = (mime: string): Kind => (mime.startsWith("image") ? "image" : mime.startsWith("audio") ? "audio" : mime.startsWith("video") ? "video" : "other");
const kindIcon = (mime: string) => ({ image: "image", audio: "music", video: "film", other: "file", all: "file" })[kindOf(mime)];

export function MediaSection() {
  const ws = useWorkspace();
  const { data, reload } = useApiData<{ media: MediaItem[]; usedBytes: number; limitMb: number | null }>("media");
  const [source, setSource] = useState<"uploads" | "library">("uploads");
  const [kind, setKind] = useState<Kind>("all");
  const [tag, setTag] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [stock, setStock] = useState<"photos" | "avatars" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const all = data?.media ?? [];
  const pool = useMemo(() => all.filter((m) => (source === "library" ? m.bundled : !m.bundled)), [all, source]);
  const tags = useMemo(() => [...new Set(pool.flatMap((m) => m.tags))].sort(), [pool]);
  const ql = q.trim().toLowerCase();
  const shown = pool.filter(
    (m) =>
      (kind === "all" || kindOf(m.mime) === kind) &&
      (!tag || m.tags.includes(tag)) &&
      (!ql || m.filename.toLowerCase().includes(ql) || m.tags.some((t) => t.toLowerCase().includes(ql))),
  );
  const preview = previewId ? all.find((m) => m.id === previewId) ?? null : null;

  useEffect(() => {
    if (tag && !tags.includes(tag)) setTag(null);
  }, [tag, tags]);

  async function upload(files: FileList | File[] | null) {
    const list = Array.from(files ?? []);
    if (!list.length) return;
    if (!ws.canEdit) {
      toast.error("Viewers can't upload files");
      return;
    }
    setUploading(list.length);
    let ok = 0;
    for (const f of list) {
      const form = new FormData();
      form.append("file", await resizeImageFile(f));
      if (tag) form.append("tags", tag);
      try {
        await ws.api("media", { form });
        ok++;
      } catch {
        // toasted by ws.api
      }
      setUploading((n) => n - 1);
    }
    setUploading(0);
    if (ok) toast.success(`Uploaded ${ok} file${ok === 1 ? "" : "s"}`);
    setSource("uploads");
    await reload();
  }

  const used = data?.usedBytes ?? 0;
  const limit = data?.limitMb != null ? data.limitMb * 1024 * 1024 : null;
  const pct = limit ? Math.min(100, (used / limit) * 100) : 0;

  return (
    <div
      className="relative flex min-h-full flex-col"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragOver(false);
        upload(e.dataTransfer.files);
      }}
    >
      <SectionHeader
        title="Media"
        description="Everything uploaded to this world — covers, map backgrounds, audio, handouts."
        actions={
          ws.canEdit && (
            <div className="flex gap-1.5">
              <Button size="sm" variant="panel" onClick={() => fileRef.current?.click()} disabled={uploading > 0}>
                <Icon name={uploading ? "loader-circle" : "upload"} size={13} className={uploading ? "animate-spin" : undefined} />
                {uploading ? `Uploading ${uploading}…` : "Upload"}
              </Button>
              <Button size="sm" variant="panel" onClick={() => setStock("photos")}>
                <Icon name="camera" size={13} /> Photos
              </Button>
              <Button size="sm" variant="panel" onClick={() => setStock("avatars")}>
                <Icon name="smile" size={13} /> Avatars
              </Button>
            </div>
          )
        }
      />

      <div className="mb-4 rounded-xl border border-line bg-white/[0.02] p-3">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 text-muted">
            <Icon name="hard-drive" size={13} /> Storage
          </span>
          <span>
            <span className="font-medium">{formatBytes(used)}</span>
            <span className="text-muted"> / {limit ? formatBytes(limit) : "Unlimited"}</span>
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className={cn("h-full rounded-full transition-all", pct > 90 ? "bg-rose-400" : "bg-accent")} style={{ width: `${limit ? Math.max(pct, used ? 1 : 0) : 3}%` }} />
        </div>
        {limit && pct > 90 && <p className="mt-1.5 text-[11px] text-rose-300">Almost full — delete unused files or upgrade your plan for more space.</p>}
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Segmented
          value={source}
          onChange={setSource}
          options={[
            { value: "uploads", label: `Uploads${data ? ` · ${all.filter((m) => !m.bundled).length}` : ""}`, icon: "folder" },
            { value: "library", label: `Library${data ? ` · ${all.filter((m) => m.bundled).length}` : ""}`, icon: "library" },
          ]}
        />
        <Segmented value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k.value, label: k.label }))} />
        <div className="relative ml-auto w-44">
          <Icon name="search" size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search media…" className="h-8 pl-8 text-xs" aria-label="Search media" />
        </div>
      </div>
      {tags.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1">
          {tags.map((t) => (
            <button
              key={t}
              onClick={() => setTag(tag === t ? null : t)}
              className={cn("flex h-6 items-center gap-1 rounded-md border px-2 text-[11px] transition", tag === t ? "border-accent/60 bg-accent/15 text-fg" : "border-line text-muted hover:text-fg")}
            >
              <Icon name="tag" size={10} />
              {t}
            </button>
          ))}
        </div>
      )}

      {data === null ? (
        <div className="py-10 text-center text-xs text-muted">Loading…</div>
      ) : shown.length ? (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
          {shown.map((m) => (
            <button
              key={m.id}
              onClick={() => setPreviewId(m.id)}
              className="group relative aspect-square overflow-hidden rounded-lg bg-white/5 text-left ring-accent transition hover:ring-2"
              aria-label={m.filename}
            >
              {kindOf(m.mime) === "image" ? (
                <img src={m.url} alt={m.filename} loading="lazy" className="h-full w-full object-cover" />
              ) : kindOf(m.mime) === "video" ? (
                <video src={m.url} muted preload="metadata" className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full place-items-center text-muted">
                  <Icon name={kindIcon(m.mime)} size={22} />
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-1.5 pt-5 pb-1 text-[10px] text-white/90 opacity-0 transition group-hover:opacity-100">
                <div className="truncate">{m.filename}</div>
              </div>
              {kindOf(m.mime) !== "image" && <span className="absolute top-1 right-1 rounded bg-black/50 px-1 text-[9px] text-white/80 uppercase">{m.mime.split("/")[1]?.slice(0, 5)}</span>}
              {m.source && <LicenseChip license={m.source.license} className="absolute top-1 left-1" />}
            </button>
          ))}
        </div>
      ) : source === "uploads" && !pool.length ? (
        <button onClick={() => ws.canEdit && fileRef.current?.click()} className="w-full">
          <EmptyState icon="image-plus" title="No media yet">
            Drop images, audio or video here, or click to upload. Up to 25 MB per file.
          </EmptyState>
        </button>
      ) : (
        <EmptyState icon="search-x" title="Nothing matches these filters" />
      )}

      {dragOver && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-xl border-2 border-dashed border-accent bg-black/40 text-white backdrop-blur-sm">
          <div className="flex flex-col items-center gap-2 text-sm">
            <Icon name="upload" size={22} />
            Drop to upload{tag ? ` with tag “${tag}”` : ""}
          </div>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        multiple
        hidden
        accept="image/*,audio/*,video/*,application/pdf,.glb"
        onChange={(e) => {
          upload(e.target.files);
          e.target.value = "";
        }}
      />

      <Dialog open={!!stock} onOpenChange={(o) => !o && setStock(null)}>
        <DialogContent
          title={stock === "avatars" ? "Generate an avatar" : "Add a photo"}
          description={
            stock === "avatars"
              ? "Avatars are drawn on this server with DiceBear — pick a style; the seed decides the face."
              : "Openly licensed photos. The author, source and licence are saved with every import."
          }
          className="w-[min(94vw,760px)]"
        >
          {stock === "photos" && (
            <PhotoSearch
              columns={4}
              gridClassName="max-h-[56vh]"
              tags={tag ? [tag] : undefined}
              onImported={() => {
                setSource("uploads");
                reload();
              }}
            />
          )}
          {stock === "avatars" && (
            <AvatarPicker
              columns={6}
              tags={tag ? [tag] : undefined}
              onImported={() => {
                toast.success("Avatar added to media");
                setSource("uploads");
                reload();
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {preview && (
        <MediaPreview
          item={preview}
          canEdit={ws.canEdit && !preview.bundled}
          onClose={() => setPreviewId(null)}
          onChanged={reload}
          onDeleted={() => {
            setPreviewId(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

function MediaPreview({ item, canEdit, onClose, onChanged, onDeleted }: { item: MediaItem; canEdit: boolean; onClose: () => void; onChanged: () => void; onDeleted: () => void }) {
  const ws = useWorkspace();
  const [name, setName] = useState(item.filename);
  const [confirm, setConfirm] = useState(false);
  const k = kindOf(item.mime);

  async function patch(body: { filename?: string; tags?: string[] }) {
    await ws.api("media", { method: "PATCH", body: { id: item.id, ...body } });
    onChanged();
  }

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent title={item.filename.length > 60 ? `${item.filename.slice(0, 57)}…` : item.filename} className="w-[min(94vw,780px)]">
          <div className="grid gap-4 md:grid-cols-[1fr_250px]">
            <div className="grid min-h-64 place-items-center overflow-hidden rounded-xl bg-black/30">
              {k === "image" && <img src={item.url} alt={item.filename} className="max-h-[60vh] w-full object-contain" />}
              {k === "video" && <video src={item.url} controls className="max-h-[60vh] w-full" />}
              {k === "audio" && (
                <div className="flex w-full flex-col items-center gap-4 p-6">
                  <Icon name="audio-lines" size={40} className="text-muted" />
                  <audio src={item.url} controls className="w-full" />
                </div>
              )}
              {k === "other" && (
                <div className="flex flex-col items-center gap-2 p-6 text-sm text-muted">
                  <Icon name="file" size={36} />
                  {item.mime}
                </div>
              )}
            </div>
            <div className="space-y-3 text-sm">
              <div>
                <Label>Name</Label>
                <Input
                  value={name}
                  disabled={!canEdit}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={() => name.trim() && name.trim() !== item.filename && patch({ filename: name.trim() })}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <Label>Tags</Label>
                <TagInput tags={item.tags} disabled={!canEdit} onChange={(tags) => patch({ tags })} />
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                <dt className="text-muted">Type</dt>
                <dd className="truncate">{item.mime}</dd>
                <dt className="text-muted">Size</dt>
                <dd>{formatBytes(item.size)}</dd>
                {item.width && item.height ? (
                  <>
                    <dt className="text-muted">Dimensions</dt>
                    <dd>
                      {item.width} × {item.height}
                    </dd>
                  </>
                ) : null}
                <dt className="text-muted">Added</dt>
                <dd>{formatDate(item.createdAt)}</dd>
                {item.bundled && (
                  <>
                    <dt className="text-muted">Source</dt>
                    <dd>Throughline library</dd>
                  </>
                )}
              </dl>
              {item.source && <SourceDetails source={item.source} />}
              <div className="flex flex-wrap gap-1.5">
                {item.source && (
                  <Button size="xs" variant="outline" onClick={() => copyText(item.source!.attribution, "Credit copied")}>
                    <Icon name="quote" size={12} /> Copy credit
                  </Button>
                )}
                <Button size="xs" variant="outline" onClick={() => copyText(`${window.location.origin}${item.url}`, "Link copied")}>
                  <Icon name="link" size={12} /> Copy link
                </Button>
                <a href={item.url} target="_blank" rel="noreferrer" className="inline-flex h-6 items-center gap-1 rounded-md border border-line px-2 text-[11px] font-medium hover:bg-white/5">
                  <Icon name="external-link" size={12} /> Open original
                </a>
              </div>
              {canEdit && (
                <Button size="sm" variant="danger" onClick={() => setConfirm(true)}>
                  <Icon name="trash-2" size={13} /> Delete file
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Delete “${item.filename}”?`}
        description="The file is removed permanently. Covers, map backgrounds and media blocks that use it will show an empty image."
        confirmLabel="Delete file"
        danger
        onConfirm={async () => {
          await ws.api("media", { method: "DELETE", body: { id: item.id } });
          toast.success("File deleted");
          onDeleted();
        }}
      />
    </>
  );
}
