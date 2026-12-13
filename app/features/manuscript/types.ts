// Shared (isomorphic) types for Manuscript payloads.
import type { WikiLang } from "~/features/wiki/lang";
import type { ChapterStyle, StoryCover, StoryStyling } from "~/lib/types";

/** Per-language story metadata (`stories.i18n`): other content languages only. */
export type StoryI18n = Record<string, { title?: string; subtitle?: string; description?: string } | undefined>;
/** Per-language chapter metadata (`chapters.i18n`); the text itself is the draft's `body@<lang>`. */
export type ChapterI18n = Record<string, { title?: string } | undefined>;

/** The reader's language on /read and /play (same shape as the wiki's; `enabled` = languages with content). */
export type ReaderLang = WikiLang;
export type TranslationState = "full" | "partial" | "none";

export type TiptapJSON = { type: string; attrs?: Record<string, any>; content?: TiptapJSON[]; text?: string; marks?: Array<{ type: string; attrs?: Record<string, any> }> };

export interface DraftInfo {
  id: string;
  name: string;
  words: number;
  updatedAt: string;
}

export interface ChapterInfo {
  id: string;
  title: string;
  sort: number;
  currentDraftId: string | null;
  published: boolean;
  publishedAt: string | null;
  publishedWords: number;
  /** The current draft changed after the last publish (or a different draft is active). */
  changedSincePublish: boolean;
  style: ChapterStyle;
  imageUrl: string | null;
  audioUrl: string | null;
  drafts: DraftInfo[];
  /** Words in the current draft. */
  words: number;
  /** Translated titles per content language. */
  i18n: ChapterI18n;
  /** Languages the current draft has a translated body in (from documents.i18n, updated on collab save). */
  bodyLangs: string[];
}

export interface NoteInfo {
  id: string;
  title: string;
  chapterId: string | null;
  anchorText: string | null;
  preview: string;
  updatedAt: string;
}

export interface StoryDetail {
  id: string;
  worldId: string;
  title: string;
  subtitle: string | null;
  author: string | null;
  cover: StoryCover;
  styling: StoryStyling;
  publishSlug: string | null;
  published: boolean;
  chapters: ChapterInfo[];
  notes: NoteInfo[];
  updatedAt: string;
  /** "interactive" stories are written as branching scenes in a story-flow document. */
  format: "linear" | "interactive";
  flowDocId: string | null;
  flowPublishedAt: string | null;
  /** Translated title / subtitle per content language. */
  i18n: StoryI18n;
}

export interface StorySummary {
  id: string;
  title: string;
  subtitle: string | null;
  author: string | null;
  cover: StoryCover;
  published: boolean;
  publishSlug: string | null;
  chapterCount: number;
  publishedCount: number;
  words: number;
  updatedAt: string;
  format: "linear" | "interactive";
  /** Interactive stories: number of scenes. */
  sceneCount: number;
  /** Translated title / subtitle per content language. */
  i18n?: StoryI18n;
}

export interface StoryQuota {
  used: number;
  /** null = unlimited */
  max: number | null;
  plan: string;
}

export interface ExportChapter {
  id: string;
  title: string;
  published: boolean;
  style: ChapterStyle;
  imageUrl: string | null;
  doc: TiptapJSON;
}

export interface ExportPayload {
  story: { title: string; subtitle: string | null; author: string | null; cover: StoryCover; slug: string | null };
  chapters: ExportChapter[];
}

/** Public reader payload. */
export interface ReaderChapter {
  id: string;
  title: string;
  style: ChapterStyle;
  imageUrl: string | null;
  audioUrl: string | null;
  doc: TiptapJSON;
  words: number;
  /** Shown in the default language because it isn't translated into the reader's language yet. */
  untranslated?: boolean;
}

export interface ReaderStory {
  slug: string;
  /** Reader language (resolved from ?lang= → cookie → Accept-Language → the world default). */
  lang: ReaderLang;
  /** How much of the story exists in the reader's language. */
  translation: TranslationState;
  title: string;
  subtitle: string | null;
  author: string | null;
  cover: StoryCover;
  styling: StoryStyling;
  worldName: string;
  /** card id → public wiki URL (only cards published on the world's wiki). */
  cardLinks: Record<string, string>;
  chapters: ReaderChapter[];
}
