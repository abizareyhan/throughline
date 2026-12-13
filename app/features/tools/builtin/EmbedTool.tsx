// Embed tool — YouTube / Vimeo videos, audio and video files, PDFs and images.
import { useState } from "react";
import { useYMapValue } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import type { DocEditorProps } from "~/workspace/editor-types";

type EmbedKind = "youtube" | "vimeo" | "audio" | "video" | "pdf" | "image" | "unknown";

export function detectEmbed(url: string, mime?: string | null): { kind: EmbedKind; src: string } {
  const u = url.trim();
  if (!u) return { kind: "unknown", src: "" };
  const yt = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/i);
  if (yt) {
    const t = u.match(/[?&]t=(\d+)/)?.[1];
    return { kind: "youtube", src: `https://www.youtube-nocookie.com/embed/${yt[1]}${t ? `?start=${t}` : ""}` };
  }
  const vm = u.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vm) return { kind: "vimeo", src: `https://player.vimeo.com/video/${vm[1]}` };
  const m = mime ?? "";
  const path = u.split(/[?#]/)[0].toLowerCase();
  if (m.startsWith("audio/") || /\.(mp3|ogg|oga|wav|m4a|flac|aac|opus)$/.test(path)) return { kind: "audio", src: u };
  if (m.startsWith("video/") || /\.(mp4|webm|mov|ogv)$/.test(path)) return { kind: "video", src: u };
  if (m === "application/pdf" || path.endsWith(".pdf")) return { kind: "pdf", src: u };
  if (m.startsWith("image/") || /\.(png|jpe?g|gif|webp|avif|svg)$/.test(path)) return { kind: "image", src: u };
  return { kind: "unknown", src: u };
}

const safeUrl = (u: string) => /^(https?:\/\/|\/media\/)/i.test(u.trim());

export default function EmbedTool({ collab, readOnly = false, embedded }: DocEditorProps) {
  const [url, setUrl] = useYMapValue<string>(collab.data, "url", "");
  const [mime, setMime] = useYMapValue<string | null>(collab.data, "mime", null);
  const [caption, setCaption] = useYMapValue<string>(collab.data, "caption", "");
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(!url);
  const e = detectEmbed(url, mime);

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!safeUrl(draft)) return;
    collab.ydoc.transact(() => {
      setUrl(draft.trim());
      setMime(null);
    });
    setEditing(false);
  };

  const picker = (
    <MediaPicker
      accept="any"
      align="start"
      onSelect={(m) => {
        collab.ydoc.transact(() => {
          setUrl(m.url);
          setMime(m.mime);
          if (!caption) setCaption(m.filename);
        });
        setEditing(false);
      }}
      trigger={
        <button type="button" className="flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-xs hover:bg-white/10">
          <Icon name="images" size={14} /> From media
        </button>
      }
    />
  );

  if (!url || (editing && !readOnly))
    return (
      <div className="grid h-full place-items-center p-6">
        {readOnly ? (
          <p className="text-sm text-muted">Nothing embedded yet.</p>
        ) : (
          <form onSubmit={submit} className="w-full max-w-lg text-center">
            <Icon name="square-play" size={26} className="mx-auto text-accent" />
            <p className="mt-3 text-sm">Paste a YouTube or Vimeo link, or a link to an audio file, video, PDF or image.</p>
            <div className="mt-4 flex gap-2">
              <input
                autoFocus
                value={draft}
                onChange={(ev) => setDraft(ev.target.value)}
                placeholder="https://…"
                className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-white/5 px-3 text-sm outline-none focus:border-accent/60"
              />
              <button type="submit" disabled={!safeUrl(draft)} className="h-9 rounded-lg bg-white px-3 text-xs font-medium text-neutral-900 disabled:opacity-40">
                Embed
              </button>
            </div>
            {draft && !safeUrl(draft) && <p className="mt-2 text-xs text-rose-300">Links must start with https://</p>}
            <div className="mt-3 flex justify-center gap-2">
              {picker}
              {url && (
                <button type="button" onClick={() => setEditing(false)} className="h-9 rounded-lg px-3 text-xs text-muted hover:text-fg">
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    );

  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-0 flex-1 items-center justify-center bg-black/30">
        {e.kind === "youtube" || e.kind === "vimeo" ? (
          <iframe
            src={e.src}
            title={caption || "Embedded video"}
            className="aspect-video max-h-full w-full"
            allow="fullscreen; picture-in-picture; encrypted-media"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : e.kind === "audio" ? (
          <div className="w-full max-w-lg p-6 text-center">
            <Icon name="audio-lines" size={32} className="mx-auto mb-4 text-accent" />
            <audio controls src={e.src} className="w-full" />
          </div>
        ) : e.kind === "video" ? (
          <video controls src={e.src} className="max-h-full max-w-full" />
        ) : e.kind === "pdf" ? (
          <iframe src={e.src} title={caption || "PDF"} className="h-full w-full bg-white" />
        ) : e.kind === "image" ? (
          <img src={e.src} alt={caption} className="max-h-full max-w-full object-contain" />
        ) : (
          <div className="p-6 text-center text-sm text-muted">
            <Icon name="link-2-off" size={22} className="mx-auto mb-2" />
            This link can't be embedded.
            <a href={e.src} target="_blank" rel="noreferrer noopener" className="mt-2 block text-accent hover:underline">
              Open it in a new tab
            </a>
          </div>
        )}
      </div>
      {(!embedded || caption) && (
        <div className="flex h-10 shrink-0 items-center gap-2 border-t border-line/60 px-3">
          {readOnly ? (
            <span className="flex-1 truncate text-xs text-muted">{caption}</span>
          ) : (
            <input value={caption} onChange={(ev) => setCaption(ev.target.value)} placeholder="Add a caption" className="h-7 min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted/60" />
          )}
          {!readOnly && (
            <button onClick={() => (setDraft(url.startsWith("/media/") ? "" : url), setEditing(true))} className="flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-muted hover:bg-white/10 hover:text-fg">
              <Icon name="replace" size={12} /> Change
            </button>
          )}
        </div>
      )}
    </div>
  );
}
