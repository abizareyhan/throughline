// Shared, isomorphic types (safe to import from client and server).
import type { TermOverrides } from "./terms";

/** Runtime list so callers can count/iterate the kinds; PropertyKind is derived from it. */
export const PROPERTY_KINDS = [
  "text",
  "number",
  "card", // single card reference
  "cards", // multiple card references
  "tags",
  "date",
  "select",
  "url",
  "boolean",
] as const;

export type PropertyKind = (typeof PROPERTY_KINDS)[number];

export type DatePrecision = "year" | "month" | "day" | "hour";

/** A property definition on a card type (the type's default property set). */
export interface PropertyDef {
  id: string;
  name: string;
  kind: PropertyKind;
  icon?: string;
  /** For card/cards: restrict picker to these type ids (and their subtypes). */
  targetTypeIds?: string[];
  /** For select. */
  options?: string[];
  /** For card/cards: optional relationship type used as the graph edge label. */
  relationshipTypeId?: string;
  /** For date: default precision when empty or created. */
  precision?: DatePrecision;
  /** Optional custom placeholder text. */
  placeholder?: string;
}

export type PropertyValue = string | number | boolean | string[] | null;

/** A property value that applies from a period on (temporal worlds, see app/lib/epochs.ts). */
export interface TemporalValue {
  sinceEpochId: string;
  /** Through the end of this period; unset = until the next override (inherited forward). */
  untilEpochId?: string | null;
  value: PropertyValue;
}

/**
 * A property's values in one context (Public, Private… — app/lib/contexts.ts): its own baseline and its own
 * timeline, same semantics as the default ones. Each context carries its value forward until changed or ended.
 */
export interface ContextValue {
  contextId: string;
  /** This context's baseline. Unset = follow the default timeline until this context's first override. */
  value?: PropertyValue;
  /** Overrides from a period on, scoped to this context (like PropertyEntry.temporal). */
  temporal?: TemporalValue[];
}

/** A property instance on a card; ordered. */
export interface PropertyEntry extends PropertyDef {
  /** Default value (before the first period, and wherever no temporal override applies). */
  value: PropertyValue;
  /** Defined by the card's type (synced) vs. added ad-hoc on this card. */
  fromType?: boolean;
  /** Temporal overrides — each holds from its period on, inherited forward until the next one. */
  temporal?: TemporalValue[];
  /** Values that differ per context; `value` / `temporal` above are the default context. */
  contexts?: ContextValue[];
}

export type PropertyValues = PropertyEntry[];

/**
 * Card cover shape. Portrait 3:4, square 1:1 and wide 4:3 sit beside the properties;
 * "landscape" is the full-width banner (the name predates the other shapes and is stored data).
 */
export const COVER_SHAPES = ["portrait", "square", "wide", "landscape"] as const;
export type CoverShape = (typeof COVER_SHAPES)[number];
export const COVER_SIZES = ["sm", "md", "lg"] as const;
export type CoverSize = (typeof COVER_SIZES)[number];

/**
 * A look: one of a card's cover images (outfit, portrait, a place before and after…). Stored as
 * `meta.appearances`; see ~/lib/looks for the primary / "By period" rules.
 */
export interface CardAppearance {
  id: string;
  url: string;
  label: string;
  focus?: { x: number; y: number } | null;
  isDefault?: boolean;
}

/** How a card with several looks shows them on its cover: dots, a thumbnail strip, or nothing. */
export type CoverLooksDisplay = "dots" | "strip" | "off";

export interface GalleryBlockItem {
  id: string;
  url: string;
  caption?: string;
  /** Alt text for screen readers (falls back to the caption). */
  alt?: string;
  /** Focal point when the image is cropped to the gallery's shape. */
  focus?: { x: number; y: number } | null;
}

export type GalleryLayout = "grid" | "masonry" | "filmstrip";
export type GalleryAspect = "square" | "landscape" | "portrait" | "wide" | "original";

export interface GalleryBlockData {
  layout?: GalleryLayout;
  /** Columns for grid / masonry; 0 or missing = fit to the width. */
  columns?: number;
  gap?: "sm" | "md" | "lg";
  /** Tile shape for grid and filmstrip thumbnails. */
  aspect?: GalleryAspect;
  /** Crop to the shape, or show the whole image. */
  fit?: "cover" | "contain";
  captions?: "below" | "overlay" | "hidden";
  items?: GalleryBlockItem[];
}

export interface TypeSettings {
  imageOrientation: CoverShape;
  /** Cards of this type appear on the published wiki. */
  siteVisible: boolean;
  /** When temporal mode is enabled, whether to show the latest (current) or earliest (baseline) value on the unexpanded card. Defaults to "latest". */
  temporalDisplay?: "latest" | "earliest";
  /**
   * Property ids (this type's or inherited) shown when hovering its cards in the world graph, in the cards'
   * property order. Unset or empty: the nearest parent type's choice, else the first few filled-in properties.
   */
  graphTooltip?: string[];
}

/** A saved world-graph arrangement (graph → Layout → Presets), shared with everyone in the world. */
export interface GraphPreset {
  id: string;
  name: string;
  /** The layout, its settings and the display toggles (a GraphSettings subset). */
  settings: Record<string, unknown>;
  /** Hidden types and the like (GraphFilters). */
  filters: Record<string, unknown>;
  updatedAt: string;
  updatedBy?: string;
}

export interface WorldPreferences {
  entityDetection: boolean;
  autoLink: boolean;
  /** Throughline extra: include relation-tree edges in the world graph. */
  graphIncludeTrees?: boolean;
  /** Throughline extra: include map/timeline/canvas placements in the graph. */
  graphIncludePlacements?: boolean;
  /** Saved graph layouts (see GraphPreset); edited through /api/worlds/:id/graph-presets. */
  graphPresets?: GraphPreset[];
  /** Starter kit the world was created from (informational). */
  kit?: string;
  /** Custom vocabulary ("Card" → "Entry", "Wiki" → "Guidebook"…). */
  terms?: TermOverrides;
  /** Vocabulary for other UI languages: { id: { card: { one: "Entri", many: "Entri" } } }. */
  termsI18n?: Partial<Record<string, TermOverrides>>;
  /**
   * Content languages. `default` is the language the base text is written in (fields without a
   * suffix); `enabled` lists every language the world is written/translated in (incl. the default).
   * Translations live in `@lang` fields — see app/i18n/content.ts.
   */
  languages?: ContentLanguages;
  /** Temporal mode (opt-in): relationships and property values can change across periods (`epochs` table). */
  temporal?: TemporalSettings;
}

export type TemporalGranularity = "year" | "month" | "day";

export interface TemporalSettings {
  enabled: boolean;
  /** Precision of period dates in this world. */
  granularity: TemporalGranularity;
}

export interface ContentLanguages {
  default: string;
  enabled: string[];
}

export type WikiVisibility = "private" | "unlisted" | "public" | "password" | "invite";
export const WIKI_VISIBILITIES: WikiVisibility[] = ["private", "unlisted", "public", "password", "invite"];

export interface WikiGridItem {
  id: string;
  size: "sm" | "md" | "lg";
}

export interface WikiSection {
  id: string;
  name: string;
  docIds: string[];
}

export interface WikiSettings {
  visibility: WikiVisibility;
  layout: "default" | "traditional";
  /** Throughline extra: re-publish automatically on every save. */
  autoPublish?: boolean;
  subdomain?: string;
  customDomain?: string;
  bannerUrl?: string;
  title?: string;
  description?: string;
  headerFont?: string;
  bodyFont?: string;
  colors?: { background?: string; text?: string; accent?: string };
  featuredIds?: string[];
  grid?: WikiGridItem[];
  grouping?: "type" | "manual";
  sections?: WikiSection[];
  /** Document kinds not shown on the site. */
  hiddenKinds?: string[];
  /** Traditional layout: view per section key. */
  sectionViews?: Record<string, "grid" | "list" | "gallery">;
  footer?: string | null;
  shareImageUrl?: string | null;
  path?: string | null;
  colorPreset?: string | null;
  foldAll?: boolean | null;
}

export interface ThemeConfig {
  mode: "dark" | "light";
  /** Preset key (see app/lib/themes.ts) or an image URL. */
  background: string;
  /** 0..1 */
  grain: number;
  /** px of backdrop blur on panels */
  blur: number;
  headingFont: string;
  bodyFont: string;
  accent: string;
  /** Panel colour (any alpha is dropped: panels are opaque) */
  surface: string;
  text: string;
  /** Legacy: ignored (surfaces are always opaque, see themeTokens). */
  transparency: boolean;
}

export interface CalendarMonth {
  name: string;
  days: number;
}

export interface CalendarEra {
  id: string;
  name: string;
  suffix: string;
  /** Length in years; last era may be open-ended (null). */
  length: number | null;
}

export interface CalendarPreset {
  id: string;
  name: string;
  hoursPerDay: number;
  months: CalendarMonth[];
  /** Linear mode suffixes (e.g. "BC" / "AD"). */
  suffixBefore: string;
  suffixAfter: string;
  mode: "linear" | "eras";
  eras: CalendarEra[];
}

export interface StoryCover {
  style: "hardcover" | "paperback" | "paper";
  imageUrl?: string;
  color?: string;
  texture?: "none" | "linen" | "leather" | "grain" | "dots";
  title?: string;
  subtitle?: string;
  textColor?: string;
}

export interface StoryStyling {
  font?: string;
  mode?: "dark" | "light";
  background?: string;
  readingMode?: "scroll" | "paged";
}

export interface ChapterStyle {
  font?: string;
  mode?: "dark" | "light";
  background?: string;
  matchImage?: boolean;
  imagePosition?: "top" | "side" | "none";
  titlePosition?: "center" | "left";
  readingMode?: "scroll" | "paged";
}

/** Minimal document summary used in sidebars, pickers, graph, palette. */
export interface DocSummary {
  id: string;
  kind: string;
  title: string;
  typeId: string | null;
  folderId: string | null;
  parentId: string | null;
  icon: string | null;
  coverUrl: string | null;
  appearances?: CardAppearance[];
  coverTemporal?: TemporalValue[];
  aliases: string[];
  hidden: boolean;
  sort: number;
  updatedAt: string;
  /** Translated titles by content language (from documents.i18n). Use `useDocTitle()` to display. */
  titles?: Record<string, string>;
}

export interface TypeSummary {
  id: string;
  parentId: string | null;
  name: string;
  pluralName: string | null;
  icon: string;
  color: string;
  sort: number;
  settings?: TypeSettings;
  /** Name per content language: { id: { name, pluralName } } (World settings → Types → Settings). */
  i18n?: Record<string, { name?: string; pluralName?: string }>;
}
