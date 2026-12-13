// Stock photos behind one interface: Openverse and Wikimedia Commons (no key, reusable licences
// only), Pexels (PEXELS_API_KEY) and Unsplash (UNSPLASH_ACCESS_KEY). Providers without a key are
// hidden. Server-only: keys never reach the browser, and the browser never picks the URL we download
// — every listed result is HMAC-signed, and imports only accept signed results.
import { createHmac, timingSafeEqual } from "node:crypto";
import { imageSize } from "~/features/mcp/image.server";
import type { MediaSource } from "./media-source";
import { getEnv } from "./runtime.server";

export type PhotoProviderId = "openverse" | "wikimedia" | "pexels" | "unsplash";
export type Orientation = "portrait" | "landscape" | "square";

export interface PhotoResult {
  provider: PhotoProviderId;
  id: string;
  /** Small preview for the grid (hotlinked from the provider). */
  thumb: string;
  /** What an import downloads (server-side). */
  full: string;
  width?: number;
  height?: number;
  title: string;
  author: string;
  authorUrl?: string;
  /** The photo's page on the provider. */
  url: string;
  license: string;
  licenseUrl?: string;
  creditRequired: boolean;
  attribution: string;
  /** Unsplash: must be pinged when the photo is used. */
  downloadLocation?: string;
  color?: string;
}

export interface PhotoPage {
  results: PhotoResult[];
  page: number;
  hasMore: boolean;
}

export interface PhotoProviderInfo {
  id: PhotoProviderId;
  label: string;
  homepage: string;
  /** Shown under the grid (provider terms ask for it). */
  note: string;
}

export class StockError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const UA = "Throughline/1.0 (self-hosted worldbuilding app)";
export const PER_PAGE = 20;
const env = (k: string) => getEnv(k)?.trim() || "";
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const stripHtml = (s: string) =>
  s
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&[a-z]+;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Provider rate-limit state seen on the last response (the sample builder uses it to save quota). */
export const rateLimits: Partial<Record<PhotoProviderId, { remainingDay?: number; remainingBurst?: number; at: number }>> = {};

async function get(url: URL | string, headers: Record<string, string> = {}) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", ...headers }, signal: AbortSignal.timeout(20_000) });
  return res;
}

// ─── Openverse ──────────────────────────────────────────────────────────────

const OV_LICENCES: Record<string, { label: (v: string) => string; credit: boolean; verb: string }> = {
  cc0: { label: () => "CC0 1.0", credit: false, verb: "is marked with" },
  pdm: { label: () => "Public Domain Mark 1.0", credit: false, verb: "is marked with" },
  by: { label: (v) => `CC BY ${v || "4.0"}`, credit: true, verb: "is licensed under" },
  "by-sa": { label: (v) => `CC BY-SA ${v || "4.0"}`, credit: true, verb: "is licensed under" },
};

async function searchOpenverse(q: string, page: number, orientation?: Orientation): Promise<PhotoPage> {
  const u = new URL("https://api.openverse.org/v1/images/");
  u.searchParams.set("q", q);
  u.searchParams.set("license", "cc0,pdm,by,by-sa"); // reusable only: never NC / ND
  u.searchParams.set("page_size", String(PER_PAGE));
  u.searchParams.set("page", String(page));
  u.searchParams.set("mature", "false");
  if (orientation) u.searchParams.set("aspect_ratio", orientation === "portrait" ? "tall" : orientation === "landscape" ? "wide" : "square");
  const res = await get(u);
  const day = res.headers.get("x-ratelimit-available-anon_sustained");
  const burst = res.headers.get("x-ratelimit-available-anon_burst");
  rateLimits.openverse = { remainingDay: day != null ? Number(day) : undefined, remainingBurst: burst != null ? Number(burst) : undefined, at: Date.now() };
  if (res.status === 429) throw new StockError("Openverse is rate-limiting this server — try again in a minute (or add a Pexels/Unsplash key).", 429);
  if (res.status === 400 && page > 1) return { results: [], page, hasMore: false };
  if (!res.ok) throw new StockError(`Openverse search failed (${res.status})`, 502);
  const d = (await res.json()) as { page_count?: number; results?: any[] };
  const results = (d.results ?? [])
    .filter((r) => OV_LICENCES[r.license] && r.url && !/\.(svg|tiff?)(\?|$)/i.test(r.url))
    .map((r): PhotoResult => {
      const lic = OV_LICENCES[r.license];
      const license = lic.label(String(r.license_version ?? ""));
      const title = clip(String(r.title || "Untitled"), 140);
      const author = clip(String(r.creator || "Unknown"), 100);
      return {
        provider: "openverse",
        id: String(r.id),
        thumb: String(r.thumbnail || r.url),
        full: String(r.url),
        width: r.width ?? undefined,
        height: r.height ?? undefined,
        title,
        author,
        authorUrl: r.creator_url || undefined,
        url: String(r.foreign_landing_url || r.url),
        license,
        licenseUrl: r.license_url || undefined,
        creditRequired: lic.credit,
        attribution: `“${title}” by ${author} ${lic.verb} ${license}${r.source ? ` (via ${r.source}, found on Openverse)` : ""}.`,
      };
    });
  return { results, page, hasMore: page < (d.page_count ?? 0) };
}

// ─── Wikimedia Commons ──────────────────────────────────────────────────────

/** Commons short names like "PDM-owner", "PD-old-100", "Public domain" → "Public domain". */
export function normalizeLicense(label: string) {
  return /^(pd\b|pd-|pdm|public domain)/i.test(label.trim()) && !/mark 1\.0/i.test(label) ? "Public domain" : label;
}

/** Commons only hosts free files, but GFDL-only / custom terms are skipped: CC0, public domain, CC BY, CC BY-SA. */
const COMMONS_OK = /^(cc0|pd|public domain|cc-by-(sa-)?[\d.]+)/i;

async function searchCommons(q: string, page: number, orientation?: Orientation): Promise<PhotoPage> {
  const u = new URL("https://commons.wikimedia.org/w/api.php");
  const p = u.searchParams;
  p.set("action", "query");
  p.set("format", "json");
  p.set("formatversion", "2");
  p.set("generator", "search");
  p.set("gsrsearch", `${q} filetype:bitmap filew:>700`);
  p.set("gsrnamespace", "6");
  p.set("gsrlimit", String(PER_PAGE));
  p.set("gsroffset", String((page - 1) * PER_PAGE));
  p.set("prop", "imageinfo");
  p.set("iiprop", "url|size|mime|extmetadata");
  p.set("iiurlwidth", "1280");
  p.set("iiextmetadatafilter", "LicenseShortName|License|Artist|ObjectName|AttributionRequired|LicenseUrl");
  const res = await get(u);
  if (res.status === 429) throw new StockError("Wikimedia Commons is rate-limiting this server — try again shortly.", 429);
  if (!res.ok) throw new StockError(`Wikimedia Commons search failed (${res.status})`, 502);
  const d = (await res.json()) as { continue?: unknown; query?: { pages?: any[] } };
  const pages = [...(d.query?.pages ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const results: PhotoResult[] = [];
  for (const pg of pages) {
    const ii = pg.imageinfo?.[0];
    const md = ii?.extmetadata ?? {};
    const code = String(md.License?.value ?? "");
    const short = String(md.LicenseShortName?.value ?? code);
    if (!ii || !/^image\/(jpeg|png|webp)$/.test(ii.mime) || !(COMMONS_OK.test(code) || COMMONS_OK.test(short))) continue;
    if (/\b(nc|nd)\b/i.test(short)) continue;
    if (orientation && ii.width && ii.height) {
      const r = ii.width / ii.height;
      if (orientation === "portrait" && r > 0.95) continue;
      if (orientation === "landscape" && r < 1.1) continue;
    }
    const pd = /^(pd|public domain|cc0)/i.test(code) || /^(public domain|cc0|pdm)/i.test(short);
    const title = clip(stripHtml(String(md.ObjectName?.value ?? pg.title.replace(/^File:/, "").replace(/\.[a-z]+$/i, ""))), 140);
    const author = clip(stripHtml(String(md.Artist?.value ?? "")) || "Unknown", 100);
    const license = normalizeLicense(code === "pd" ? "Public domain" : short);
    const full = String(ii.thumburl || ii.url);
    results.push({
      provider: "wikimedia",
      id: String(pg.pageid),
      thumb: full.replace(/\/\d+px-/, "/330px-"),
      full,
      width: ii.width,
      height: ii.height,
      title,
      author,
      url: String(ii.descriptionurl),
      license,
      licenseUrl: md.LicenseUrl?.value || undefined,
      creditRequired: !pd,
      attribution: `“${title}” by ${author}${pd ? ` (${license})` : `, licensed under ${license}`}, via Wikimedia Commons.`,
    });
  }
  return { results, page, hasMore: !!d.continue };
}

// ─── Pexels ─────────────────────────────────────────────────────────────────

async function searchPexels(q: string, page: number, orientation?: Orientation): Promise<PhotoPage> {
  const u = new URL("https://api.pexels.com/v1/search");
  u.searchParams.set("query", q);
  u.searchParams.set("per_page", String(PER_PAGE));
  u.searchParams.set("page", String(page));
  if (orientation) u.searchParams.set("orientation", orientation);
  const res = await get(u, { Authorization: env("PEXELS_API_KEY") });
  if (res.status === 429) throw new StockError("Pexels rate limit reached — try again later.", 429);
  if (!res.ok) throw new StockError(`Pexels search failed (${res.status})`, 502);
  const d = (await res.json()) as { photos?: any[]; next_page?: string };
  const results = (d.photos ?? []).map(
    (p): PhotoResult => ({
      provider: "pexels",
      id: String(p.id),
      thumb: String(p.src?.medium ?? p.src?.small),
      full: `${String(p.src?.original).split("?")[0]}?auto=compress&cs=tinysrgb&w=1600`,
      width: p.width,
      height: p.height,
      title: clip(String(p.alt || "Photo"), 140),
      author: clip(String(p.photographer || "Unknown"), 100),
      authorUrl: p.photographer_url || undefined,
      url: String(p.url),
      license: "Pexels License",
      licenseUrl: "https://www.pexels.com/license/",
      creditRequired: false,
      attribution: `Photo by ${p.photographer} on Pexels.`,
      color: p.avg_color || undefined,
    }),
  );
  return { results, page, hasMore: !!d.next_page };
}

// ─── Unsplash ───────────────────────────────────────────────────────────────

const unsplashUtm = (url: string) => `${url}${url.includes("?") ? "&" : "?"}utm_source=${encodeURIComponent(env("UNSPLASH_APP_NAME") || "throughline")}&utm_medium=referral`;
const unsplashHeaders = () => ({ Authorization: `Client-ID ${env("UNSPLASH_ACCESS_KEY")}`, "Accept-Version": "v1" });

async function searchUnsplash(q: string, page: number, orientation?: Orientation): Promise<PhotoPage> {
  const u = new URL("https://api.unsplash.com/search/photos");
  u.searchParams.set("query", q);
  u.searchParams.set("per_page", String(PER_PAGE));
  u.searchParams.set("page", String(page));
  u.searchParams.set("content_filter", "high");
  if (orientation) u.searchParams.set("orientation", orientation === "square" ? "squarish" : orientation);
  const res = await get(u, unsplashHeaders());
  if (res.status === 403 || res.status === 429) throw new StockError("Unsplash rate limit reached — try again later.", 429);
  if (!res.ok) throw new StockError(`Unsplash search failed (${res.status})`, 502);
  const d = (await res.json()) as { results?: any[]; total_pages?: number };
  const results = (d.results ?? []).map((p): PhotoResult => {
    const name = clip(String(p.user?.name || p.user?.username || "Unknown"), 100);
    return {
      provider: "unsplash",
      id: String(p.id),
      thumb: String(p.urls?.small ?? p.urls?.thumb),
      full: `${String(p.urls?.raw)}&w=1600&fm=jpg&q=82&fit=max`,
      width: p.width,
      height: p.height,
      title: clip(String(p.alt_description || p.description || "Photo"), 140),
      author: name,
      authorUrl: p.user?.links?.html ? unsplashUtm(p.user.links.html) : undefined,
      url: unsplashUtm(String(p.links?.html ?? "https://unsplash.com")),
      license: "Unsplash License",
      licenseUrl: "https://unsplash.com/license",
      // The licence itself doesn't require it, but Unsplash's API guidelines do: credit photographer + Unsplash.
      creditRequired: true,
      attribution: `Photo by ${name} on Unsplash.`,
      downloadLocation: p.links?.download_location || undefined,
      color: p.color || undefined,
    };
  });
  return { results, page, hasMore: page < (d.total_pages ?? 0) };
}

/** Unsplash API guideline: trigger the download endpoint whenever a photo is used (imported). */
export async function trackUnsplashDownload(location: string) {
  if (!location.startsWith("https://api.unsplash.com/")) return;
  await get(location, unsplashHeaders()).catch(() => null);
}

// ─── Registry ───────────────────────────────────────────────────────────────

const PROVIDERS: Array<PhotoProviderInfo & { enabled: () => boolean; search: typeof searchOpenverse }> = [
  {
    id: "openverse",
    label: "Openverse",
    homepage: "https://openverse.org",
    note: "Openly licensed images (CC0, public domain, CC BY, CC BY-SA). Credit is kept with every import.",
    enabled: () => env("THROUGHLINE_DISABLE_OPENVERSE") !== "1",
    search: searchOpenverse,
  },
  {
    id: "wikimedia",
    label: "Wikimedia Commons",
    homepage: "https://commons.wikimedia.org",
    note: "Free-licensed photos and public-domain artworks from Wikimedia Commons.",
    enabled: () => env("THROUGHLINE_DISABLE_COMMONS") !== "1",
    search: searchCommons,
  },
  {
    id: "pexels",
    label: "Pexels",
    homepage: "https://www.pexels.com",
    note: "Photos provided by Pexels.",
    enabled: () => !!env("PEXELS_API_KEY"),
    search: searchPexels,
  },
  {
    id: "unsplash",
    label: "Unsplash",
    homepage: "https://unsplash.com",
    note: "Photos from Unsplash — the photographer and Unsplash are credited.",
    enabled: () => !!env("UNSPLASH_ACCESS_KEY"),
    search: searchUnsplash,
  },
];

/** Enabled providers, keyed providers first (they give the best photos). */
export function photoProviders(): PhotoProviderInfo[] {
  const order: PhotoProviderId[] = ["unsplash", "pexels", "openverse", "wikimedia"];
  return PROVIDERS.filter((p) => p.enabled())
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
    .map(({ id, label, homepage, note }) => ({ id, label, homepage, note }));
}

// Small in-memory cache: paging back and forth shouldn't spend provider quota.
const cache = new Map<string, { at: number; page: PhotoPage }>();
const TTL = 15 * 60_000;

export async function searchPhotos(provider: string, query: string, opts: { page?: number; orientation?: Orientation } = {}): Promise<PhotoPage> {
  const p = PROVIDERS.find((x) => x.id === provider && x.enabled());
  if (!p) throw new StockError(`Photo provider "${provider}" isn't available on this server.`);
  const q = query.trim().slice(0, 200);
  if (!q) return { results: [], page: 1, hasMore: false };
  const page = Math.max(1, Math.min(50, Math.floor(opts.page ?? 1)));
  const key = `${p.id}|${q.toLowerCase()}|${page}|${opts.orientation ?? ""}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.page;
  const result = await p.search(q, page, opts.orientation);
  cache.set(key, { at: Date.now(), page: result });
  if (cache.size > 300) cache.delete(cache.keys().next().value!);
  return result;
}

// ─── Signing (the browser can't make us download arbitrary URLs) ────────────

const secret = () => getEnv("SESSION_SECRET") || "throughline-dev-secret";
const signable = (r: PhotoResult) =>
  JSON.stringify([r.provider, r.id, r.full, r.title, r.author, r.authorUrl ?? "", r.url, r.license, r.licenseUrl ?? "", r.creditRequired, r.attribution, r.downloadLocation ?? ""]);

export function signResult(r: PhotoResult) {
  return createHmac("sha256", secret()).update(`stock:${signable(r)}`).digest("base64url");
}

export function verifyResult(r: PhotoResult, token: unknown) {
  if (typeof token !== "string" || !r || typeof r !== "object") return false;
  const want = Buffer.from(signResult(r));
  const got = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}

// ─── Download + process ─────────────────────────────────────────────────────

export async function fetchImage(url: string, maxBytes = 40 * 1024 * 1024): Promise<Buffer> {
  const u = new URL(url);
  if (u.protocol !== "https:") throw new StockError("Only https images can be imported.");
  const res = await fetch(u, { headers: { "User-Agent": UA, Accept: "image/avif,image/webp,image/jpeg,image/png,image/*;q=0.8" }, signal: AbortSignal.timeout(45_000), redirect: "follow" });
  if (!res.ok || !res.body) throw new StockError(`Image download failed (${res.status})`, 502);
  const type = res.headers.get("content-type") ?? "";
  if (!type.startsWith("image/")) throw new StockError("The provider didn't return an image.", 502);
  if (Number(res.headers.get("content-length") ?? 0) > maxBytes) throw new StockError("Image is too large to import.", 413);
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    total += chunk.length;
    if (total > maxBytes) throw new StockError("Image is too large to import.", 413);
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function detectImageFormat(buf: Buffer): { mime: string; ext: string } {
  if (buf.length >= 4 && buf.readUInt32BE(0) === 0x89504e47) return { mime: "image/png", ext: "png" };
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (buf.length >= 3 && buf.toString("ascii", 0, 3) === "GIF") return { mime: "image/gif", ext: "gif" };
  return { mime: "image/jpeg", ext: "jpg" };
}

export function sourceOf(r: PhotoResult): MediaSource {
  return {
    provider: r.provider,
    id: r.id,
    title: r.title,
    author: r.author,
    authorUrl: r.authorUrl,
    url: r.url,
    license: r.license,
    licenseUrl: r.licenseUrl,
    attribution: r.attribution,
    creditRequired: r.creditRequired,
    importedAt: new Date().toISOString(),
  };
}

/** Download a (signed) result ready for the media table. */
export async function importPhoto(r: PhotoResult, _o: { max?: number } = {}) {
  if (r.provider === "unsplash" && r.downloadLocation) await trackUnsplashDownload(r.downloadLocation);
  const data = await fetchImage(r.full);
  const dims = imageSize(data);
  const { mime, ext } = detectImageFormat(data);
  return { data, mime, ext, width: dims?.width ?? null, height: dims?.height ?? null, source: sourceOf(r) };
}

export const slugForFile = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "image";
