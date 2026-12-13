// Right-edge rail: world Media (drag onto the board) and Find images (search world + bundled library).
// Throughline keeps image search local — nothing is sent to third-party image search.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { cn } from "~/components/ui/cn";
import type { Translator } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { resizeImageFile } from "~/lib/image-resize.client";
import { useWorkspace } from "~/workspace/context";
import { MEDIA_MIME } from "./model";
import { ToolButton } from "./shared/board";

interface MediaRow {
  id: string;
  url: string;
  mime: string;
  filename: string;
  tags: string[];
  bundled: boolean;
  width: number | null;
  height: number | null;
}

export interface InsertableImage {
  url: string;
  width?: number | null;
  height?: number | null;
}

export function measureImage(url: string): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const t = setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      clearTimeout(t);
      resolve(img.naturalWidth ? { w: img.naturalWidth, h: img.naturalHeight } : null);
    };
    img.onerror = () => {
      clearTimeout(t);
      resolve(null);
    };
    img.src = url;
  });
}

/** Upload image files to the world's media library. */
export async function uploadImages(worldId: string, files: File[], t: Translator): Promise<InsertableImage[]> {
  const images = files.filter((f) => f.type.startsWith("image/"));
  if (!images.length) {
    if (files.length) toast.error(t("views.canvas.onlyImages"));
    return [];
  }
  const form = new FormData();
  for (const f of images) form.append("file", await resizeImageFile(f));
  const res = await fetch(`/api/worlds/${worldId}/media`, { method: "POST", body: form });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    toast.error(json.error ?? t("views.canvas.uploadFailed"));
    return [];
  }
  const saved: Array<{ url: string; width?: number | null; height?: number | null }> = json.files ?? [json];
  return saved.map((s) => ({ url: s.url, width: s.width, height: s.height }));
}

export function MediaRail({ onInsert }: { onInsert: (m: InsertableImage) => void }) {
  const ws = useWorkspace();
  const t = useT();
  const [open, setOpen] = useState<null | "media" | "find">(null);
  const [items, setItems] = useState<MediaRow[] | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(
    () =>
      fetch(`/api/worlds/${ws.world.id}/media`)
        .then((r) => r.json())
        .then((d) => setItems((d.media ?? []) as MediaRow[]))
        .catch(() => setItems([])),
    [ws.world.id],
  );
  useEffect(() => {
    if (open && items === null) load();
  }, [open, items, load]);

  const images = useMemo(() => (items ?? []).filter((m) => m.mime.startsWith("image")), [items]);
  const worldMedia = images.filter((m) => !m.bundled);
  const found = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const hit = (m: MediaRow) => !ql || m.filename.toLowerCase().includes(ql) || m.tags.some((t) => t.toLowerCase().includes(ql));
    return [...images.filter((m) => !m.bundled && hit(m)), ...images.filter((m) => m.bundled && hit(m))];
  }, [images, q]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const saved = await uploadImages(ws.world.id, [...files], t);
      if (saved.length) toast.success(t("views.canvas.imagesUploaded", { count: saved.length }));
      await load();
    } finally {
      setBusy(false);
    }
  };

  const grid = (list: MediaRow[], empty: React.ReactNode) =>
    items === null ? (
      <div className="py-8 text-center text-xs text-muted">{t("common.loading")}</div>
    ) : list.length ? (
      <div className="grid grid-cols-2 gap-1.5">
        {list.map((m) => (
          <button
            key={m.id}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(MEDIA_MIME, JSON.stringify({ url: m.url, width: m.width, height: m.height }));
              e.dataTransfer.effectAllowed = "copy";
            }}
            onClick={() => onInsert({ url: m.url, width: m.width, height: m.height })}
            aria-label={t("views.canvas.mediaItemTitle", { name: m.filename })}
            className="group relative aspect-square cursor-grab overflow-hidden rounded-lg bg-white/5 ring-accent hover:ring-2 active:cursor-grabbing"
          >
            <img src={m.url} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" />
            {m.bundled && <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[9px] text-white/80">{t("views.canvas.library")}</span>}
          </button>
        ))}
      </div>
    ) : (
      <div className="py-8 text-center text-xs text-muted">{empty}</div>
    );

  return (
    <>
      <div data-board-ui className="panel absolute top-1/2 right-2 z-20 flex -translate-y-1/2 flex-col gap-0.5 rounded-xl p-1 shadow-lg">
        <ToolButton icon="images" label={t("views.canvas.media")} side="left" active={open === "media"} onClick={() => setOpen((o) => (o === "media" ? null : "media"))} />
        <ToolButton icon="scan-search" label={t("views.canvas.findImages")} side="left" active={open === "find"} onClick={() => setOpen((o) => (o === "find" ? null : "find"))} />
      </div>
      {open && (
        <div data-board-ui className="panel-raised absolute top-2 right-13 bottom-2 z-20 flex w-72 flex-col rounded-2xl p-3 shadow-2xl animate-pop">
          <div className="mb-2 flex items-center gap-2">
            <Icon name={open === "media" ? "images" : "scan-search"} size={15} className="text-muted" />
            <span className="flex-1 font-heading text-sm">{open === "media" ? t("views.canvas.media") : t("views.canvas.findImages")}</span>
            <button aria-label={t("common.close")} onClick={() => setOpen(null)} className="grid h-6 w-6 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg">
              <Icon name="x" size={14} />
            </button>
          </div>
          {open === "media" ? (
            <>
              <button
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  upload(e.dataTransfer.files);
                }}
                className={cn("mb-2 flex h-16 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line text-xs text-muted hover:bg-white/5", busy && "opacity-60")}
              >
                <Icon name={busy ? "loader-circle" : "upload"} size={15} className={busy ? "animate-spin" : ""} />
                {busy ? t("views.canvas.uploading") : t("views.canvas.uploadFiles")}
              </button>
              <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">{grid(worldMedia, t("views.canvas.noMedia"))}</div>
            </>
          ) : (
            <>
              <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("views.canvas.searchMedia")} className="mb-2 h-8" />
              <p className="mb-2 text-[11px] leading-snug text-muted">{t("views.canvas.findHint")}</p>
              <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">{grid(found, q ? t("views.canvas.noImagesMatch") : t("views.canvas.noImages"))}</div>
            </>
          )}
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
        </div>
      )}
    </>
  );
}
