/**
 * Real imagery for the sample worlds: DiceBear avatars for people (rendered locally), openly licensed
 * photos for everything else (Openverse / Wikimedia Commons by default; Pexels or Unsplash with
 * SAMPLES_PHOTO_PROVIDER=pexels|unsplash and a key).
 *
 * Every search and every photo is cached under scripts/samples/.cache/ (search/<provider>/<hash(query)>.json,
 * img/<provider>/<id>.jpg + .json with the licence), so re-seeding is fast and works offline once cached.
 * Callers fall back to the procedural SVG art when this returns null.
 *
 * Query syntax (scripts/samples/imagery-queries.ts or CardSpec.photo):
 *   "misty harbour"            Openverse (falls back to Commons when rate-limited / nothing found)
 *   "commons: medieval seal"   Wikimedia Commons first
 *   "old brass astrolabe #2"   skip the first two usable results
 *
 * Env: SAMPLES_PHOTOS=0 (no photos, SVG art only) · SAMPLES_OFFLINE=1 (cache only) ·
 *      SAMPLES_PHOTO_PROVIDER=pexels|unsplash|wikimedia|openverse · SAMPLES_OPENVERSE_RESERVE=20
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AVATAR_BACKGROUNDS, avatarSource, renderAvatar } from "~/lib/avatars.server";
import type { MediaSource } from "~/lib/media-source";
import { fetchImage, normalizeLicense, rateLimits, searchPhotos, sourceOf, type Orientation, type PhotoProviderId, type PhotoResult } from "~/lib/stock.server";
import { toJpeg } from "../lib/to-jpeg";

export const CACHE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), ".cache");
const OFFLINE = process.env.SAMPLES_OFFLINE === "1";
const DISABLED = process.env.SAMPLES_PHOTOS === "0";
const RESERVE = Number(process.env.SAMPLES_OPENVERSE_RESERVE ?? 20);

export type Variant = "cover" | "media" | "banner" | "icon";
const VARIANTS: Record<Variant, { max?: number; width?: number; height?: number; quality: number }> = {
  cover: { max: 1000, quality: 80 },
  media: { max: 1400, quality: 80 },
  banner: { width: 1600, height: 500, quality: 80 },
  icon: { width: 384, height: 384, quality: 82 },
};

export interface SampleImage {
  data: Buffer;
  mime: string;
  ext: string;
  width?: number;
  height?: number;
  source: MediaSource;
}

export type AvatarBackground = keyof typeof AVATAR_BACKGROUNDS;

// ─── stats (printed per world) ──────────────────────────────────────────────

const stats = { photos: {} as Record<string, number>, avatars: 0, fallbacks: [] as string[], network: 0 };
export function takeImageryStats() {
  const s = { photos: { ...stats.photos }, avatars: stats.avatars, fallbacks: [...stats.fallbacks], network: stats.network };
  stats.photos = {};
  stats.avatars = 0;
  stats.fallbacks = [];
  stats.network = 0;
  return s;
}
export function noteFallback(what: string) {
  stats.fallbacks.push(what);
}

// ─── helpers ────────────────────────────────────────────────────────────────

const hash = (s: string) => createHash("sha1").update(s).digest("hex").slice(0, 16);
const safe = (s: string) => s.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return null;
  }
}
async function writeJson(file: string, data: unknown) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data, null, 1));
}
const exists = (file: string) =>
  stat(file).then(
    () => true,
    () => false,
  );

const ALIASES: Record<string, PhotoProviderId> = { openverse: "openverse", commons: "wikimedia", wikimedia: "wikimedia", pexels: "pexels", unsplash: "unsplash" };

export function parsePhotoQuery(raw: string) {
  let q = raw.trim();
  let provider: PhotoProviderId | undefined;
  let skip = 0;
  const m = /^(openverse|commons|wikimedia|pexels|unsplash):\s*/i.exec(q);
  if (m) {
    provider = ALIASES[m[1].toLowerCase()];
    q = q.slice(m[0].length);
  }
  const p = /\s+#(\d+)$/.exec(q);
  if (p) {
    skip = Number(p[1]);
    q = q.slice(0, p.index);
  }
  return { q: q.trim(), provider, skip };
}

function providerOrder(preferred?: PhotoProviderId): PhotoProviderId[] {
  const env = process.env.SAMPLES_PHOTO_PROVIDER as PhotoProviderId | undefined;
  const first = preferred ?? (env && ALIASES[env] ? ALIASES[env] : "openverse");
  return [...new Set<PhotoProviderId>([first, "openverse", "wikimedia"])];
}

// ─── search (cached per provider + query) ──────────────────────────────────

let lastOpenverse = 0;
let openverseOff = false;

async function cachedSearch(provider: PhotoProviderId, q: string): Promise<PhotoResult[] | null> {
  const file = path.join(CACHE_DIR, "search", provider, `${hash(q.toLowerCase())}.json`);
  const hit = await readJson<{ results: PhotoResult[] }>(file);
  if (hit) return hit.results;
  if (OFFLINE) return null;
  if (provider === "openverse") {
    if (openverseOff) return null;
    const left = rateLimits.openverse?.remainingDay;
    if (left != null && left <= RESERVE) {
      openverseOff = true;
      console.log(`  · Openverse daily quota low (${left} left) — using Wikimedia Commons for the rest of this run`);
      return null;
    }
    const wait = lastOpenverse + 3300 - Date.now(); // anonymous burst limit: 20/min
    if (wait > 0) await sleep(wait);
    lastOpenverse = Date.now();
  }
  try {
    stats.network++;
    const page = await searchPhotos(provider, q);
    await writeJson(file, { provider, query: q, at: new Date().toISOString(), results: page.results });
    return page.results;
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (provider === "openverse" && status === 429) {
      openverseOff = true;
      console.log("  · Openverse is rate-limiting — using Wikimedia Commons for the rest of this run");
    } else if (!/isn't available/.test(String((e as Error).message))) console.warn(`  · ${provider} search failed for "${q}": ${(e as Error).message}`);
    return null;
  }
}

// ─── photos (master copy cached, variants cut locally) ─────────────────────

async function master(r: PhotoResult): Promise<{ data: Buffer; source: MediaSource } | null> {
  const base = path.join(CACHE_DIR, "img", r.provider, safe(r.id));
  const meta = await readJson<{ source: MediaSource }>(`${base}.json`);
  if (meta) {
    const data = await readFile(`${base}.jpg`).catch(() => null);
    if (data) {
      const license = normalizeLicense(meta.source.license);
      const source = license === meta.source.license ? meta.source : { ...meta.source, license, attribution: meta.source.attribution.replace(meta.source.license, license) };
      return { data, source };
    }
  }
  if (OFFLINE || (await exists(`${base}.fail`))) return null;
  try {
    stats.network++;
    const raw = await fetchImage(r.full);
    const img = await toJpeg(raw, { max: 1600, quality: 88 });
    const source = sourceOf(r);
    await mkdir(path.dirname(base), { recursive: true });
    await writeFile(`${base}.jpg`, img.data);
    await writeJson(`${base}.json`, { source, result: r });
    return { data: img.data, source };
  } catch (e) {
    await mkdir(path.dirname(base), { recursive: true });
    await writeFile(`${base}.fail`, String((e as Error).message));
    return null;
  }
}

const aspect = (r: PhotoResult) => (r.width && r.height ? r.width / r.height : 1.4);
function ranked(results: PhotoResult[], orientation?: Orientation) {
  const usable = results.filter((r) => !r.width || r.width >= 500);
  if (!orientation) return usable;
  const miss = (r: PhotoResult) => {
    const a = aspect(r);
    return orientation === "portrait" ? (a <= 1.05 ? 0 : a <= 1.45 ? 1 : 2) : orientation === "landscape" ? (a >= 1.2 ? 0 : a >= 0.95 ? 1 : 2) : Math.abs(a - 1) < 0.3 ? 0 : 1;
  };
  return usable.map((r, i) => ({ r, i, m: miss(r) })).sort((a, b) => a.m - b.m || a.i - b.i).map((x) => x.r);
}

/**
 * A photo for `query` (see syntax above), not already in `used` (photo keys of this world).
 * Returns null when every provider fails — the caller keeps its generated art.
 */
export async function samplePhoto(query: string, o: { variant: Variant; orientation?: Orientation; used: Set<string> }): Promise<SampleImage | null> {
  if (DISABLED || !query.trim()) return null;
  const { q, provider, skip } = parsePhotoQuery(query);
  for (const p of providerOrder(provider)) {
    const results = await cachedSearch(p, q);
    if (!results?.length) continue;
    const list = ranked(results, o.orientation).filter((r) => !o.used.has(`${r.provider}:${r.id}`));
    for (const r of [...list.slice(skip), ...list.slice(0, skip)].slice(0, 6)) {
      const m = await master(r);
      if (!m) continue;
      o.used.add(`${r.provider}:${r.id}`);
      const v = VARIANTS[o.variant];
      const out = await toJpeg(m.data, v);
      stats.photos[r.provider] = (stats.photos[r.provider] ?? 0) + 1;
      return { data: out.data, mime: "image/jpeg", ext: "jpg", width: out.width, height: out.height, source: m.source };
    }
  }
  return null;
}

/** A DiceBear avatar (SVG, rendered locally — no network, no cache needed). */
export function sampleAvatar(style: string, seed: string, background: AvatarBackground = "pastel"): SampleImage {
  stats.avatars++;
  const svg = renderAvatar(style, seed, { background: AVATAR_BACKGROUNDS[background] });
  return { data: Buffer.from(svg), mime: "image/svg+xml", ext: "svg", width: 512, height: 512, source: avatarSource(style, seed) };
}
