// Stock photos (Openverse · Wikimedia Commons · Pexels · Unsplash) and DiceBear avatars for the media
// pickers. Everything goes through /api/worlds/:id/media/stock — API keys, downloads and avatar
// rendering stay on the server; imports keep the author + licence in media.source.
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { cn } from "~/components/ui/cn";
import { PROVIDER_LABELS, type MediaSource } from "~/lib/media-source";
import { useWorkspace } from "~/workspace/context";
import type { PickedMedia } from "./MediaPicker";

interface ProviderInfo {
  id: string;
  label: string;
  homepage: string;
  note: string;
}

export interface AvatarStyleInfo {
  id: string;
  label: string;
  hint: string;
  creator: string;
  license: string;
  licenseUrl: string | null;
  source: string | null;
  creditRequired: boolean;
}

interface StockConfig {
  providers: ProviderInfo[];
  avatarStyles: AvatarStyleInfo[];
  backgrounds: string[];
}

interface PhotoHit {
  provider: string;
  id: string;
  thumb: string;
  full: string;
  width?: number;
  height?: number;
  title: string;
  author: string;
  authorUrl?: string;
  url: string;
  license: string;
  licenseUrl?: string;
  creditRequired: boolean;
  attribution: string;
  color?: string;
  token: string;
}

type Orientation = "" | "portrait" | "landscape" | "square";

const EMPTY: StockConfig = { providers: [], avatarStyles: [], backgrounds: [] };
const configCache = new Map<string, Promise<StockConfig>>();

export function useStockConfig(worldId: string) {
  const [cfg, setCfg] = useState<StockConfig | null>(null);
  useEffect(() => {
    let p = configCache.get(worldId);
    if (!p) {
      p = fetch(`/api/worlds/${worldId}/media/stock`)
        .then((r) => (r.ok ? (r.json() as Promise<StockConfig>) : EMPTY))
        .catch(() => {
          configCache.delete(worldId);
          return EMPTY;
        });
      configCache.set(worldId, p);
    }
    let live = true;
    p.then((c) => live && setCfg(c));
    return () => {
      live = false;
    };
  }, [worldId]);
  return cfg;
}

const ls = {
  get(k: string) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* private mode */
    }
  },
};

/** "CC0 1.0" → "CC0", "CC BY-SA 2.0" → "CC BY-SA", "Unsplash License" → "Unsplash". */
export function shortLicense(l: string) {
  if (/^CC0/i.test(l)) return "CC0";
  if (/^Public domain|Public Domain Mark/i.test(l)) return "PD";
  const cc = /^CC (BY(?:-SA)?)/i.exec(l);
  if (cc) return `CC ${cc[1].toUpperCase()}`;
  if (/free for personal/i.test(l)) return "Free use";
  return l.replace(/ License$/i, "");
}

export function LicenseChip({ license, className }: { license: string; className?: string }) {
  return <span className={cn("rounded bg-black/60 px-1 py-px text-[9px] font-medium tracking-wide text-white/90", className)}>{shortLicense(license)}</span>;
}

const ORIENTATIONS: Array<{ value: Orientation; icon: string; label: string }> = [
  { value: "", icon: "layout-grid", label: "Any shape" },
  { value: "portrait", icon: "rectangle-vertical", label: "Portrait" },
  { value: "landscape", icon: "rectangle-horizontal", label: "Landscape" },
  { value: "square", icon: "square", label: "Square" },
];

/** Search a photo provider and import a result into the world's media. */
export function PhotoSearch({
  initialQuery = "",
  orientation: initialOrientation = "",
  onImported,
  columns = 3,
  tags,
  gridClassName,
}: {
  initialQuery?: string;
  orientation?: Orientation;
  onImported: (m: PickedMedia) => void;
  columns?: number;
  tags?: string[];
  gridClassName?: string;
}) {
  const ws = useWorkspace();
  const cfg = useStockConfig(ws.world.id);
  const [provider, setProvider] = useState<string | null>(null);
  const [q, setQ] = useState(initialQuery);
  const [orientation, setOrientation] = useState<Orientation>(initialOrientation);
  const [results, setResults] = useState<PhotoHit[] | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState<string | null>(null);
  const req = useRef(0);

  useEffect(() => {
    if (!cfg || provider) return;
    const saved = ls.get("tl:photo-provider");
    setProvider(cfg.providers.find((p) => p.id === saved)?.id ?? cfg.providers[0]?.id ?? null);
  }, [cfg, provider]);

  async function search(p = 1, append = false) {
    if (!provider || !q.trim()) return;
    const id = ++req.current;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ provider, q: q.trim(), page: String(p) });
      if (orientation) params.set("orientation", orientation);
      const res = await fetch(`/api/worlds/${ws.world.id}/media/stock?${params}`);
      const data = await res.json().catch(() => ({}));
      if (id !== req.current) return;
      if (!res.ok) throw new Error(data.error ?? `Search failed (${res.status})`);
      setResults((prev) => (append && prev ? [...prev, ...data.results.filter((r: PhotoHit) => !prev.some((x) => x.id === r.id))] : data.results));
      setPage(p);
      setHasMore(!!data.hasMore);
    } catch (e) {
      if (id === req.current) setError((e as Error).message);
    } finally {
      if (id === req.current) setLoading(false);
    }
  }

  // Re-run when the provider or shape changes (and once on open when a query was prefilled).
  useEffect(() => {
    if (provider && q.trim()) search(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, orientation]);

  async function pick(hit: PhotoHit) {
    if (!ws.canEdit) {
      toast.error("Viewers can't add media");
      return;
    }
    const { token, ...result } = hit;
    setImporting(`${hit.provider}:${hit.id}`);
    try {
      const m = await ws.api<PickedMedia>("media/stock", { body: { kind: "photo", result, token, tags } });
      toast.success(hit.creditRequired ? "Imported — its credit will show on your wiki" : "Imported");
      onImported(m);
    } catch {
      // toasted by ws.api
    } finally {
      setImporting(null);
    }
  }

  if (cfg && !cfg.providers.length)
    return <p className="py-8 text-center text-xs text-muted">No photo providers are enabled on this server.</p>;
  const info = cfg?.providers.find((p) => p.id === provider);

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          search(1);
        }}
      >
        <div className="relative flex-1">
          <Icon name="search" size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search photos — e.g. misty harbour at dawn" className="h-8 pl-8 text-xs" aria-label="Search photos" autoFocus />
        </div>
        <div className="flex gap-0.5 rounded-md bg-white/5 p-0.5" role="radiogroup" aria-label="Shape">
          {ORIENTATIONS.map((o) => (
            <button
              key={o.value || "any"}
              type="button"
              role="radio"
              aria-checked={orientation === o.value}
              aria-label={o.label}
              onClick={() => setOrientation(o.value)}
              className={cn("grid h-6 w-6 place-items-center rounded", orientation === o.value ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}
            >
              <Icon name={o.icon} size={12} />
            </button>
          ))}
        </div>
      </form>
      {cfg && cfg.providers.length > 1 && (
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Photo source">
          {cfg.providers.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={provider === p.id}
              onClick={() => {
                setProvider(p.id);
                ls.set("tl:photo-provider", p.id);
              }}
              className={cn(
                "h-6 rounded-md border px-2 text-[11px] transition",
                provider === p.id ? "border-accent/60 bg-accent/15 text-fg" : "border-line text-muted hover:text-fg",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}

      <div className={cn("grid max-h-72 gap-1.5 overflow-y-auto scrollbar-thin", gridClassName)} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {results === null && !loading && !error && (
          <p className="py-8 text-center text-xs text-muted" style={{ gridColumn: "1 / -1" }}>
            Search for a mood, a place or a thing. Results are openly licensed; the credit is saved with the image.
          </p>
        )}
        {error && (
          <p className="py-6 text-center text-xs text-rose-300" style={{ gridColumn: "1 / -1" }}>
            {error}
          </p>
        )}
        {results?.map((r) => {
          const busy = importing === `${r.provider}:${r.id}`;
          return (
            <button
              key={`${r.provider}:${r.id}`}
              type="button"
              onClick={() => pick(r)}
              disabled={!!importing}
              className="group relative aspect-square overflow-hidden rounded-lg bg-white/5 text-left ring-accent hover:ring-2 disabled:cursor-wait"
              style={r.color ? { background: r.color } : undefined}
              aria-label={`${r.title} — ${r.author} · ${r.license}`}
            >
              <img src={r.thumb} alt={r.title} loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
              <LicenseChip license={r.license} className="absolute top-1 left-1 opacity-0 transition group-hover:opacity-100" />
              <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/80 to-transparent px-1.5 pt-4 pb-1 text-[9px] text-white/90 opacity-0 transition group-hover:opacity-100">
                {r.author}
              </span>
              {busy && (
                <span className="absolute inset-0 grid place-items-center bg-black/55">
                  <Icon name="loader-circle" size={18} className="animate-spin" />
                </span>
              )}
            </button>
          );
        })}
        {results && !results.length && !loading && (
          <p className="py-6 text-center text-xs text-muted" style={{ gridColumn: "1 / -1" }}>
            Nothing found — try fewer or broader words{cfg && cfg.providers.length > 1 ? ", or another source" : ""}.
          </p>
        )}
        {loading && (
          <div className="grid place-items-center py-4 text-muted" style={{ gridColumn: "1 / -1" }}>
            <Icon name="loader-circle" size={16} className="animate-spin" />
          </div>
        )}
        {hasMore && !loading && results && results.length > 0 && (
          <button type="button" onClick={() => search(page + 1, true)} className="h-7 rounded-md text-[11px] text-muted hover:bg-white/5 hover:text-fg" style={{ gridColumn: "1 / -1" }}>
            Load more
          </button>
        )}
      </div>
      {info && (
        <p className="text-[10px] leading-snug text-muted/80">
          {info.note}{" "}
          <a href={info.homepage} target="_blank" rel="noreferrer" className="underline decoration-white/20 underline-offset-2 hover:text-fg">
            {info.label}
          </a>
        </p>
      )}
    </div>
  );
}

const BG_SWATCH: Record<string, string> = {
  pastel: "#c0aede",
  warm: "#e8c3a0",
  cool: "#a9bcd6",
  dusk: "#46405e",
  slate: "#7a8699",
  parchment: "#dfcfae",
  rose: "#fbcfe8",
};

/** Generated avatars (DiceBear, rendered on the server) for the given seed — usually the card title. */
export function AvatarPicker({ seed: initialSeed = "", onImported, columns = 4, tags }: { seed?: string; onImported: (m: PickedMedia) => void; columns?: number; tags?: string[] }) {
  const ws = useWorkspace();
  const cfg = useStockConfig(ws.world.id);
  const [seed, setSeed] = useState(initialSeed || ws.world.name);
  const [bg, setBg] = useState(() => ls.get("tl:avatar-bg") ?? "pastel");
  const [variant, setVariant] = useState(0);
  const [saving, setSaving] = useState<string | null>(null);
  const eff = useDeferredValue((variant ? `${seed.trim()} #${variant}` : seed.trim()) || "Throughline");

  async function pick(style: AvatarStyleInfo) {
    if (!ws.canEdit) {
      toast.error("Viewers can't add media");
      return;
    }
    setSaving(style.id);
    try {
      const m = await ws.api<PickedMedia>("media/stock", { body: { kind: "avatar", style: style.id, seed: eff, background: bg, tags } });
      onImported(m);
    } catch {
      // toasted
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Icon name="sprout" size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
          <Input
            value={seed}
            onChange={(e) => {
              setSeed(e.target.value);
              setVariant(0);
            }}
            placeholder="Seed (a name)"
            className="h-8 pl-8 text-xs"
            aria-label="Avatar seed"
          />
        </div>
        <button
          type="button"
          onClick={() => setVariant((v) => v + 1)}
          aria-label="Another variation"
          className="grid h-8 w-8 place-items-center rounded-md border border-line text-muted hover:bg-white/5 hover:text-fg"
        >
          <Icon name="shuffle" size={13} />
        </button>
      </div>
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Background">
        {(cfg?.backgrounds ?? Object.keys(BG_SWATCH)).map((b) => (
          <button
            key={b}
            type="button"
            role="radio"
            aria-checked={bg === b}
            aria-label={`${b} background`}
            onClick={() => {
              setBg(b);
              ls.set("tl:avatar-bg", b);
            }}
            className={cn("h-5 w-5 rounded-full ring-offset-1 ring-offset-transparent transition", bg === b ? "ring-2 ring-accent" : "ring-1 ring-white/15 hover:ring-white/40")}
            style={{ background: BG_SWATCH[b] ?? "#888" }}
          />
        ))}
        {variant > 0 && (
          <button type="button" onClick={() => setVariant(0)} className="ml-auto text-[10px] text-muted hover:text-fg">
            Reset variation
          </button>
        )}
      </div>
      <div className="grid max-h-80 gap-1.5 overflow-y-auto scrollbar-thin" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {cfg === null && <div className="col-span-full py-6 text-center text-xs text-muted">Loading…</div>}
        {cfg?.avatarStyles.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => pick(s)}
            disabled={!!saving}
            aria-label={`${s.label} by ${s.creator} — ${s.license}. ${s.hint}`}
            className="group relative flex flex-col overflow-hidden rounded-lg bg-white/5 text-left ring-accent hover:ring-2 disabled:cursor-wait"
          >
            <img
              src={`/api/worlds/${ws.world.id}/media/stock?avatar=${s.id}&seed=${encodeURIComponent(eff)}&bg=${bg}`}
              alt={`${s.label} avatar for ${eff}`}
              loading="lazy"
              className="aspect-square w-full"
            />
            <span className="flex items-center gap-1 px-1.5 py-1 text-[10px]">
              <span className="truncate">{s.label}</span>
              <span className={cn("ml-auto shrink-0 rounded px-1 text-[8.5px]", s.creditRequired ? "bg-amber-400/15 text-amber-200" : "bg-emerald-400/15 text-emerald-200")}>{shortLicense(s.license)}</span>
            </span>
            {saving === s.id && (
              <span className="absolute inset-0 grid place-items-center bg-black/55">
                <Icon name="loader-circle" size={18} className="animate-spin" />
              </span>
            )}
          </button>
        ))}
      </div>
      <p className="text-[10px] leading-snug text-muted/80">Generated on this server with DiceBear. CC BY styles are credited automatically on your wiki.</p>
    </div>
  );
}

/** Source, author and licence of an imported image (World settings → Media details). */
export function SourceDetails({ source }: { source: MediaSource }) {
  const link = (href: string | undefined | null, text: string) =>
    href ? (
      <a href={href} target="_blank" rel="noreferrer" className="underline decoration-white/25 underline-offset-2 hover:text-accent">
        {text}
      </a>
    ) : (
      text
    );
  return (
    <div className="space-y-1.5 rounded-lg border border-line bg-white/[0.03] p-2.5 text-xs">
      <div className="flex items-center gap-1.5 font-medium">
        <Icon name={source.provider === "dicebear" ? "sparkles" : "camera"} size={12} className="text-muted" />
        {source.provider === "dicebear" ? "Generated avatar" : "Imported photo"}
        {source.creditRequired && <span className="ml-auto rounded bg-amber-400/15 px-1.5 text-[10px] text-amber-200">Credit required</span>}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-muted">Source</dt>
        <dd className="truncate">{link(source.url, PROVIDER_LABELS[source.provider] ?? source.provider)}</dd>
        {source.author && (
          <>
            <dt className="text-muted">{source.provider === "dicebear" ? "Artist" : "Author"}</dt>
            <dd className="truncate">{link(source.authorUrl, source.author)}</dd>
          </>
        )}
        <dt className="text-muted">Licence</dt>
        <dd>{link(source.licenseUrl, source.license)}</dd>
        {source.seed && (
          <>
            <dt className="text-muted">Seed</dt>
            <dd className="truncate">{source.seed}</dd>
          </>
        )}
      </dl>
      <p className="text-[11px] leading-snug text-muted">{source.attribution}</p>
    </div>
  );
}
