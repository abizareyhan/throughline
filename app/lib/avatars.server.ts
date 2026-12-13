// DiceBear avatars, rendered on this server (no network, no third-party requests).
// Each style's creator and licence come from the style's own metadata. CC0 styles need no credit;
// CC BY 4.0 styles do (the wiki shows it); Bottts is "free for personal and commercial use".
import * as collection from "@dicebear/collection";
import { createAvatar, type Style } from "@dicebear/core";
import type { MediaSource } from "./media-source";

/** Styles offered in the picker (CC0 first). */
const OFFERED: Array<[id: string, label: string, hint: string]> = [
  ["lorelei", "Lorelei", "Ink line art — school, historical, fantasy"],
  ["notionists", "Notionists", "Sketchy line art — mystery, literary"],
  ["openPeeps", "Open Peeps", "Hand-drawn, colourful — contemporary"],
  ["pixelArt", "Pixel Art", "Retro game sprites — tabletop, games"],
  ["thumbs", "Thumbs", "Minimal shapes — mascots, abstract"],
  ["adventurer", "Adventurer", "Cartoon figures — adventure, fantasy"],
  ["micah", "Micah", "Flat illustration — sci-fi, modern"],
  ["personas", "Personas", "Flat, friendly — modern"],
  ["toonHead", "Toon Head", "Cartoon portraits — contemporary"],
  ["bigSmile", "Big Smile", "Bold cartoon faces"],
  ["dylan", "Dylan", "Playful, bright"],
  ["bottts", "Bottts", "Robots — AIs, androids, drones"],
];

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

type AnyStyle = Style<Record<string, unknown>> & {
  meta?: { title?: string; creator?: string; source?: string; homepage?: string; license?: { name?: string; url?: string } };
};

function styleOf(id: string): AnyStyle | null {
  if (!OFFERED.some(([s]) => s === id)) return null;
  return ((collection as unknown as Record<string, AnyStyle>)[id] ?? null) as AnyStyle | null;
}

const needsCredit = (license: string) => /^CC BY/i.test(license);

export function avatarStyles(): AvatarStyleInfo[] {
  return OFFERED.map(([id, label, hint]) => {
    const m = styleOf(id)?.meta ?? {};
    const license = m.license?.name ?? "See DiceBear";
    return { id, label, hint, creator: m.creator ?? "DiceBear", license, licenseUrl: m.license?.url ?? null, source: m.source ?? m.homepage ?? null, creditRequired: needsCredit(license) };
  });
}

export function isAvatarStyle(id: string) {
  return !!styleOf(id);
}

/** Soft backgrounds (hex without #). Pass your own per genre. */
export const AVATAR_BACKGROUNDS = {
  pastel: ["b6e3f4", "c0aede", "d1d4f9", "ffd5dc", "ffdfbf"],
  warm: ["f4d9b8", "e8c3a0", "f2c6a8", "d9b99b", "efd5c0"],
  cool: ["b8c7e0", "a9bcd6", "c3d3e8", "9fb4cf", "cfd9ea"],
  dusk: ["3b3550", "46405e", "2f3a4f", "4a3f55", "37425a"],
  slate: ["8b97a8", "7a8699", "9aa5b5", "6f7b8e", "a3adbb"],
  parchment: ["e9dcc0", "dfcfae", "efe4cc", "d8c7a3", "e4d6b7"],
  rose: ["ffd5dc", "fbcfe8", "f5d0fe", "fde2e4", "fcd5ce"],
} as const;

export function renderAvatar(style: string, seed: string, opts: { background?: readonly string[]; size?: number } = {}): string {
  const s = styleOf(style);
  if (!s) throw new Error(`Unknown avatar style "${style}"`);
  return createAvatar(s, {
    seed,
    size: opts.size ?? 512,
    backgroundColor: [...(opts.background ?? AVATAR_BACKGROUNDS.pastel)].map((c) => c.replace(/^#/, "")),
    backgroundType: ["solid"],
  }).toString();
}

export function avatarSource(style: string, seed: string): MediaSource {
  const info = avatarStyles().find((s) => s.id === style);
  const title = info?.label ?? style;
  const creator = info?.creator ?? "DiceBear";
  const license = info?.license ?? "See DiceBear";
  return {
    provider: "dicebear",
    id: `${style}:${seed}`,
    title,
    author: creator,
    url: info?.source ?? "https://www.dicebear.com",
    license,
    licenseUrl: info?.licenseUrl ?? undefined,
    attribution: `“${title}” by ${creator}${/^CC/i.test(license) ? `, licensed under ${license}` : ` (${license})`} — generated with DiceBear`,
    creditRequired: info?.creditRequired ?? false,
    style,
    seed,
    importedAt: new Date().toISOString(),
  };
}
