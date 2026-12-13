// A published story as the world's public wiki lists it (isomorphic).
import type { StoryCover } from "~/lib/types";

export interface PublicStorySummary {
  slug: string;
  title: string;
  subtitle: string | null;
  author: string | null;
  cover: StoryCover;
  format: "linear" | "interactive";
  /** /play/<slug> for interactive stories, /read/<slug> for manuscripts. */
  href: string;
  chapters: number;
  scenes: number;
  endings: number;
  words: number;
  /** Published wiki pages this story features (for “Appears in”). */
  cardIds: string[];
  /** Translated title / subtitle per content language (the wiki picks `model.lang.current`). */
  i18n?: Record<string, { title?: string; subtitle?: string }>;
}
