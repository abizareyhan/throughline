// Where an imported image came from (stored in media.source). Client-safe: used by the media UI,
// the wiki (credits under images whose licence requires one) and the sample-world builder.

export type MediaProvider = "openverse" | "wikimedia" | "pexels" | "unsplash" | "dicebear";

export interface MediaSource {
  provider: MediaProvider;
  /** The provider's id for the item (photo id; "style:seed" for avatars). */
  id: string;
  title?: string;
  author?: string;
  authorUrl?: string;
  /** Page of the original on the provider's site. */
  url?: string;
  /** Human-readable licence, e.g. "CC BY-SA 2.0", "CC0 1.0", "Pexels License", "Unsplash License". */
  license: string;
  licenseUrl?: string;
  /** Ready-made credit line (title, author, licence). */
  attribution: string;
  /** The licence (or the provider's API terms) requires a visible credit wherever the image is shown. */
  creditRequired: boolean;
  /** DiceBear avatars: style id and seed, so the avatar can be re-rendered. */
  style?: string;
  seed?: string;
  importedAt?: string;
}

export const PROVIDER_LABELS: Record<MediaProvider, string> = {
  openverse: "Openverse",
  wikimedia: "Wikimedia Commons",
  pexels: "Pexels",
  unsplash: "Unsplash",
  dicebear: "DiceBear",
};

/** A short, visible credit: "Jane Doe · CC BY 2.0" (links to the original). */
export interface MediaCredit {
  text: string;
  url: string | null;
  license: string;
  licenseUrl: string | null;
  required: boolean;
}

export function creditOf(s: MediaSource | null | undefined): MediaCredit | null {
  if (!s) return null;
  const who = s.provider === "dicebear" ? `${s.title ?? "Avatar"}${s.author ? ` by ${s.author}` : ""}` : (s.author || s.title || PROVIDER_LABELS[s.provider]);
  const via = s.provider === "unsplash" || s.provider === "pexels" ? ` on ${PROVIDER_LABELS[s.provider]}` : "";
  return { text: `${who}${via} · ${s.license}`, url: s.url ?? s.authorUrl ?? null, license: s.license, licenseUrl: s.licenseUrl ?? null, required: s.creditRequired };
}

/** "/media/abc123" (or an absolute URL to it) → "abc123". */
export function mediaIdFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return /\/media\/([A-Za-z0-9_-]{4,64})(?:[?#]|$)/.exec(url)?.[1] ?? null;
}
