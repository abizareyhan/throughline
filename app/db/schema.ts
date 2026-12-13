import { relations, sql } from "drizzle-orm";
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type {
  CalendarPreset,
  ChapterStyle,
  CoverShape,
  PropertyDef,
  PropertyValues,
  StoryCover,
  StoryStyling,
  ThemeConfig,
  TypeSettings,
  WikiSettings,
  WorldPreferences,
} from "~/lib/types";

const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => "bytea",
  toDriver: (v) => Buffer.from(v),
  fromDriver: (v) => new Uint8Array(v),
});

const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

// ─── Accounts ────────────────────────────────────────────────────────────────

export type Plan = "free" | "hobbyist" | "pro" | "studio";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  avatarColor: text("avatar_color").notNull().default("#a855f7"),
  plan: text("plan").$type<Plan>().notNull().default("free"),
  useCase: text("use_case"),
  language: text("language").notNull().default("en"),
  dyslexicFont: boolean("dyslexic_font").notNull().default(false),
  reduceTransparency: boolean("reduce_transparency").notNull().default(false),
  /** Instance admin (self-hosting): manages sign-ups and accounts at /admin. */
  isAdmin: boolean("is_admin").notNull().default(false),
  createdAt: created(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: created(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

// ─── Instance (self-hosted, one row: "default") ─────────────────────────────

export type Registration = "open" | "invite" | "closed";

export const instance = pgTable("instance", {
  id: text("id").primaryKey(),
  name: text("name").notNull().default("Throughline"),
  registration: text("registration").$type<Registration>().notNull().default("invite"),
  /** Show "Explore the demo world" on the login page (only when the demo account exists). */
  demoLogin: boolean("demo_login").notNull().default(true),
  setupAt: timestamp("setup_at", { withTimezone: true }),
  createdAt: created(),
});

// ─── Worlds ──────────────────────────────────────────────────────────────────

export const worlds = pgTable("worlds", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description").notNull().default(""),
  iconUrl: text("icon_url"),
  genres: text("genres").array().notNull().default(sql`'{}'::text[]`),
  themeId: text("theme_id"),
  theme: jsonb("theme").$type<ThemeConfig>(),
  preferences: jsonb("preferences")
    .$type<WorldPreferences>()
    .notNull()
    .default({ entityDetection: true, autoLink: true }),
  wiki: jsonb("wiki").$type<WikiSettings>().notNull().default({ visibility: "private", layout: "default" }),
  wikiPasswordHash: text("wiki_password_hash"),
  wikiPublishedAt: timestamp("wiki_published_at", { withTimezone: true }),
  calendarPresets: jsonb("calendar_presets").$type<CalendarPreset[]>().notNull().default([]),
  createdAt: created(),
  updatedAt: updated(),
});

export type Role = "owner" | "admin" | "editor" | "viewer";

export const worldMembers = pgTable(
  "world_members",
  {
    worldId: text("world_id")
      .notNull()
      .references(() => worlds.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<Role>().notNull().default("editor"),
    pinned: boolean("pinned").notNull().default(false),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.worldId, t.userId] })],
);

export const invites = pgTable("invites", {
  id: text("id").primaryKey(), // token
  worldId: text("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role").$type<Role>().notNull().default("editor"),
  invitedBy: text("invited_by").references(() => users.id, { onDelete: "set null" }),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  createdAt: created(),
});

/** Per-user workspace state for a world: open tabs, sidebar, recents. */
export const workspaceState = pgTable(
  "workspace_state",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    worldId: text("world_id")
      .notNull()
      .references(() => worlds.id, { onDelete: "cascade" }),
    state: jsonb("state").$type<Record<string, unknown>>().notNull().default({}),
    recentDocIds: text("recent_doc_ids").array().notNull().default(sql`'{}'::text[]`),
    updatedAt: updated(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.worldId] })],
);

// ─── Types & templates ──────────────────────────────────────────────────────

export const cardTypes = pgTable(
  "card_types",
  {
    id: text("id").primaryKey(),
    worldId: text("world_id")
      .notNull()
      .references(() => worlds.id, { onDelete: "cascade" }),
    parentId: text("parent_id"),
    name: text("name").notNull(),
    pluralName: text("plural_name"),
    icon: text("icon").notNull().default("file"),
    color: text("color").notNull().default("#a78bfa"),
    sort: integer("sort").notNull().default(0),
    properties: jsonb("properties").$type<PropertyDef[]>().notNull().default([]),
    template: jsonb("template").$type<Record<string, unknown> | null>(),
    settings: jsonb("settings").$type<TypeSettings>().notNull().default({ imageOrientation: "portrait", siteVisible: true, temporalDisplay: "latest" }),
    createdAt: created(),
    /** Type name per content language: { id: { name: "Tokoh", pluralName: "Tokoh" } }. */
    i18n: jsonb("i18n").$type<Record<string, { name?: string; pluralName?: string }>>().notNull().default({}),
  },
  (t) => [index("card_types_world_idx").on(t.worldId)],
);

export const relationshipTypes = pgTable(
  "relationship_types",
  {
    id: text("id").primaryKey(),
    worldId: text("world_id")
      .notNull()
      .references(() => worlds.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    inverseName: text("inverse_name"),
    icon: text("icon").notNull().default("link"),
    color: text("color").notNull().default("#94a3b8"),
    lineStyle: text("line_style").$type<"solid" | "dashed" | "dotted">().notNull().default("solid"),
    createdAt: created(),
  },
  (t) => [index("relationship_types_world_idx").on(t.worldId)],
);

/**
 * Temporal periods (World settings → Periods, opt-in via `preferences.temporal`). Tree relationships and card
 * property values can be tied to them (app/lib/epochs.ts). Dates follow the world's granularity: month/day
 * stay null for coarser worlds. A null end means "until the next period starts" (the last one is ongoing).
 */
export const epochs = pgTable(
  "epochs",
  {
    id: text("id").primaryKey(),
    worldId: text("world_id")
      .notNull()
      .references(() => worlds.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    startYear: integer("start_year"),
    startMonth: integer("start_month"),
    startDay: integer("start_day"),
    endYear: integer("end_year"),
    endMonth: integer("end_month"),
    endDay: integer("end_day"),
    color: text("color").notNull().default("#a78bfa"),
    sort: integer("sort").notNull().default(0),
    createdAt: created(),
  },
  (t) => [index("epochs_world_idx").on(t.worldId)],
);

/**
 * Property contexts (World settings → Contexts): a second axis for card property values next to periods —
 * Public, Private, With family… Each card picks its own subset (`meta.contexts`, ordered ids); a property's
 * values per context live in `PropertyEntry.contexts` (app/lib/contexts.ts). Created on the fly from cards.
 */
export const contexts = pgTable(
  "contexts",
  {
    id: text("id").primaryKey(),
    worldId: text("world_id")
      .notNull()
      .references(() => worlds.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull().default("#94a3b8"),
    sort: integer("sort").notNull().default(0),
    createdAt: created(),
  },
  (t) => [index("contexts_world_idx").on(t.worldId)],
);

// ─── Documents ──────────────────────────────────────────────────────────────

/**
 * Every workspace object is a document. `kind` decides the editor.
 * - card: TipTap body (Yjs fragment "body"), properties, aliases, cover
 * - map | canvas | tree | timeline | dialogue | soundscape | graph | tool: Yjs maps → `content` JSON
 * - draft | note: Manuscript chapter drafts and notes (TipTap body)
 */
export type DocKind =
  | "card"
  | "map"
  | "canvas"
  | "tree"
  | "timeline"
  | "graph"
  | "dialogue"
  | "soundscape"
  | "tradeRoutes"
  | "chat"
  | "tool"
  | "draft"
  | "note"
  | "storyflow";

export const folders = pgTable(
  "folders",
  {
    id: text("id").primaryKey(),
    worldId: text("world_id")
      .notNull()
      .references(() => worlds.id, { onDelete: "cascade" }),
    parentId: text("parent_id"),
    name: text("name").notNull(),
    sort: integer("sort").notNull().default(0),
    color: text("color"),
    /** New cards created in this folder default to this type; unset = derived from what the folder holds. */
    defaultTypeId: text("default_type_id").references(() => cardTypes.id, { onDelete: "set null" }),
    createdAt: created(),
  },
  (t) => [index("folders_world_idx").on(t.worldId)],
);

export const documents = pgTable(
  "documents",
  {
    id: text("id").primaryKey(),
    worldId: text("world_id")
      .notNull()
      .references(() => worlds.id, { onDelete: "cascade" }),
    kind: text("kind").$type<DocKind>().notNull(),
    title: text("title").notNull().default("Untitled"),
    typeId: text("type_id").references(() => cardTypes.id, { onDelete: "set null" }),
    folderId: text("folder_id").references(() => folders.id, { onDelete: "set null" }),
    parentId: text("parent_id"),
    toolId: text("tool_id"),
    sort: integer("sort").notNull().default(0),
    icon: text("icon"),
    coverUrl: text("cover_url"),
    coverOrientation: text("cover_orientation").$type<CoverShape>(),
    aliases: text("aliases").array().notNull().default(sql`'{}'::text[]`),
    properties: jsonb("properties").$type<PropertyValues>().notNull().default([]),
    /** Derived JSON of the document (TipTap JSON for text docs, map/canvas/etc data otherwise). */
    content: jsonb("content").$type<Record<string, unknown>>().notNull().default({}),
    contentText: text("content_text").notNull().default(""),
    /** Yjs binary state (source of truth for collaborative editing). */
    yState: bytea("y_state"),
    meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
    /** Hidden from the published wiki. */
    hidden: boolean("hidden").notNull().default(false),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: created(),
    updatedAt: updated(),
    /** Derived content translations { [lang]: DocTranslation } (source of truth: `@lang` fields in the Y.Doc). */
    i18n: jsonb("i18n").$type<import("~/i18n/content").DocI18n>().notNull().default({}),
  },
  (t) => [
    index("documents_world_idx").on(t.worldId, t.kind),
    index("documents_world_archived_idx").on(t.worldId, t.archivedAt),
    index("documents_type_idx").on(t.typeId),
    index("documents_search_idx").using("gin", sql`to_tsvector('simple', ${t.title} || ' ' || ${t.contentText})`),
  ],
);

/** Derived edges between documents (for the graph and backlinks). */
export type LinkKind = "mention" | "property" | "tree" | "map" | "timeline" | "canvas" | "dialogue" | "chat";

export const links = pgTable(
  "links",
  {
    worldId: text("world_id")
      .notNull()
      .references(() => worlds.id, { onDelete: "cascade" }),
    /** The document whose content produced this link (trees/canvases create card→card links). */
    originId: text("origin_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    sourceId: text("source_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    targetId: text("target_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    kind: text("kind").$type<LinkKind>().notNull(),
    label: text("label").notNull().default(""),
    /** Temporal worlds: the link holds from this period's start ("" = from the beginning)… */
    sinceEpochId: text("since_epoch_id").notNull().default(""),
    /** …through the end of this one ("" = for ever). Part of the key, so no NULL and no FK: links are derived —
     *  deleting a period deletes its rows and the documents re-derive them (app/lib/epochs.server.ts). */
    untilEpochId: text("until_epoch_id").notNull().default(""),
  },
  (t) => [
    primaryKey({ name: "links_pk", columns: [t.originId, t.sourceId, t.targetId, t.kind, t.label, t.sinceEpochId, t.untilEpochId] }),
    index("links_source_idx").on(t.sourceId),
    index("links_target_idx").on(t.targetId),
    index("links_world_idx").on(t.worldId),
  ],
);

export const revisions = pgTable(
  "revisions",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    content: jsonb("content").$type<Record<string, unknown>>().notNull(),
    contentText: text("content_text").notNull().default(""),
    yState: bytea("y_state"),
    label: text("label"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: created(),
  },
  (t) => [index("revisions_doc_idx").on(t.documentId, t.createdAt)],
);

export const shareLinks = pgTable("share_links", {
  id: text("id").primaryKey(), // token
  documentId: text("document_id")
    .notNull()
    .references(() => documents.id, { onDelete: "cascade" }),
  permission: text("permission").$type<"view" | "edit">().notNull().default("view"),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: created(),
});

// ─── Media ──────────────────────────────────────────────────────────────────

export const media = pgTable(
  "media",
  {
    id: text("id").primaryKey(),
    worldId: text("world_id").references(() => worlds.id, { onDelete: "cascade" }),
    uploaderId: text("uploader_id").references(() => users.id, { onDelete: "set null" }),
    filename: text("filename").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    path: text("path").notNull(),
    width: integer("width"),
    height: integer("height"),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    /** Bundled library assets are available to every world. */
    bundled: boolean("bundled").notNull().default(false),
    createdAt: created(),
    /** Imported stock photo / generated avatar: provider, author, licence, attribution. Null for uploads. */
    source: jsonb("source").$type<import("~/lib/media-source").MediaSource | null>(),
  },
  (t) => [index("media_world_idx").on(t.worldId)],
);

// ─── Published wiki (sanitised snapshot) ────────────────────────────────────

export const publishedDocuments = pgTable(
  "published_documents",
  {
    worldId: text("world_id")
      .notNull()
      .references(() => worlds.id, { onDelete: "cascade" }),
    documentId: text("document_id").notNull(),
    kind: text("kind").$type<DocKind>().notNull(),
    title: text("title").notNull(),
    typeId: text("type_id"),
    coverUrl: text("cover_url"),
    aliases: text("aliases").array().notNull().default(sql`'{}'::text[]`),
    data: jsonb("data").$type<Record<string, unknown>>().notNull(),
    searchText: text("search_text").notNull().default(""),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull().defaultNow(),
    /** Sanitised translations { [lang]: DocTranslation & { searchText } } — secrets/hidden blocks removed. */
    i18n: jsonb("i18n").$type<import("~/i18n/content").DocI18n>().notNull().default({}),
  },
  (t) => [primaryKey({ columns: [t.worldId, t.documentId] })],
);

// ─── Manuscript ──────────────────────────────────────────────────────────────────

export const stories = pgTable("stories", {
  id: text("id").primaryKey(),
  worldId: text("world_id")
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" }),
  title: text("title").notNull().default("Untitled story"),
  subtitle: text("subtitle"),
  author: text("author"),
  cover: jsonb("cover").$type<StoryCover>().notNull().default({ style: "hardcover", color: "#3b2a4d" }),
  styling: jsonb("styling").$type<StoryStyling>().notNull().default({}),
  publishSlug: text("publish_slug").unique(),
  published: boolean("published").notNull().default(false),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: created(),
  updatedAt: updated(),
  /** "linear" manuscript or "interactive" (branching scenes, choices, stats). */
  format: text("format").$type<"linear" | "interactive">().notNull().default("linear"),
  /** Interactive stories: documents.id of the collaborative story-flow document (kind "storyflow"). */
  flowDocId: text("flow_doc_id"),
  /** Interactive stories: sanitised snapshot read by the public player (/play/:slug). */
  publishedFlow: jsonb("published_flow").$type<Record<string, unknown>>(),
  flowPublishedAt: timestamp("flow_published_at", { withTimezone: true }),
  /** Per-language metadata for other content languages: { <lang>: { title?, subtitle?, description? } }. */
  i18n: jsonb("i18n").$type<Record<string, { title?: string; subtitle?: string; description?: string }>>().notNull().default({}),
});

/** Anonymous, aggregate reader statistics for interactive stories ("38% of readers chose this"). */
export const storyChoiceStats = pgTable(
  "story_choice_stats",
  {
    storyId: text("story_id")
      .notNull()
      .references(() => stories.id, { onDelete: "cascade" }),
    /** choice id, `ending:<sceneId>` or `start` */
    key: text("key").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.storyId, t.key] })],
);

export const chapters = pgTable(
  "chapters",
  {
    id: text("id").primaryKey(),
    storyId: text("story_id")
      .notNull()
      .references(() => stories.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("Untitled chapter"),
    sort: integer("sort").notNull().default(0),
    /** documents.id of the active draft (kind = "draft"). */
    currentDraftId: text("current_draft_id"),
    published: boolean("published").notNull().default(false),
    publishedContent: jsonb("published_content").$type<Record<string, unknown>>(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    style: jsonb("style").$type<ChapterStyle>().notNull().default({}),
    imageUrl: text("image_url"),
    audioUrl: text("audio_url"),
    createdAt: created(),
    /** Per-language chapter metadata: { <lang>: { title? } } (the text lives in the draft's `body@<lang>`). */
    i18n: jsonb("i18n").$type<Record<string, { title?: string }>>().notNull().default({}),
  },
  (t) => [index("chapters_story_idx").on(t.storyId, t.sort)],
);

// ─── Tools ──────────────────────────────────────────────────────────────────

export const tools = pgTable("tools", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  tagline: text("tagline").notNull().default(""),
  description: text("description").notNull().default(""),
  category: text("category").notNull().default("Writing"),
  badge: text("badge").$type<"core" | "alpha" | "beta" | null>(),
  icon: text("icon").notNull().default("wrench"),
  version: text("version").notNull().default("0.1.0"),
  /** builtin = shipped React editor (docKind); sandbox = extension rendered in an iframe. */
  runtime: text("runtime").$type<"builtin" | "sandbox">().notNull().default("builtin"),
  docKind: text("doc_kind").$type<DocKind>(),
  /** Tool offers a block usable inside cards. */
  providesBlock: boolean("provides_block").notNull().default(false),
  defaultInstalled: boolean("default_installed").notNull().default(false),
  code: text("code"),
  /** Self-hosted: an extension is a draft while you build it, then published for your worlds to use.
      There is no marketplace and no review queue. */
  status: text("status").$type<"draft" | "published">().notNull().default("published"),
  creatorId: text("creator_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: created(),
  updatedAt: updated(),
});

export const worldTools = pgTable(
  "world_tools",
  {
    worldId: text("world_id")
      .notNull()
      .references(() => worlds.id, { onDelete: "cascade" }),
    toolId: text("tool_id")
      .notNull()
      .references(() => tools.id, { onDelete: "cascade" }),
    installedAt: created(),
  },
  (t) => [primaryKey({ columns: [t.worldId, t.toolId] })],
);

// ─── Themes ─────────────────────────────────────────────────────────────────

export const themes = pgTable("themes", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  authorId: text("author_id").references(() => users.id, { onDelete: "set null" }),
  authorName: text("author_name").notNull().default("throughline"),
  isPublic: boolean("is_public").notNull().default(true),
  config: jsonb("config").$type<ThemeConfig>().notNull(),
  createdAt: created(),
});

// ─── Relations ──────────────────────────────────────────────────────────────

export const worldsRelations = relations(worlds, ({ many, one }) => ({
  owner: one(users, { fields: [worlds.ownerId], references: [users.id] }),
  members: many(worldMembers),
  documents: many(documents),
  types: many(cardTypes),
}));

export const worldMembersRelations = relations(worldMembers, ({ one }) => ({
  world: one(worlds, { fields: [worldMembers.worldId], references: [worlds.id] }),
  user: one(users, { fields: [worldMembers.userId], references: [users.id] }),
}));

export const documentsRelations = relations(documents, ({ one }) => ({
  world: one(worlds, { fields: [documents.worldId], references: [worlds.id] }),
  type: one(cardTypes, { fields: [documents.typeId], references: [cardTypes.id] }),
}));

export const storiesRelations = relations(stories, ({ many }) => ({
  chapters: many(chapters),
}));

export const chaptersRelations = relations(chapters, ({ one }) => ({
  story: one(stories, { fields: [chapters.storyId], references: [stories.id] }),
}));

export type User = typeof users.$inferSelect;
export type World = typeof worlds.$inferSelect;
export type Doc = typeof documents.$inferSelect;
export type CardType = typeof cardTypes.$inferSelect;
export type Folder = typeof folders.$inferSelect;
export type Media = typeof media.$inferSelect;
export type Story = typeof stories.$inferSelect;
export type Chapter = typeof chapters.$inferSelect;
export type Tool = typeof tools.$inferSelect;
export type Theme = typeof themes.$inferSelect;
export type RelationshipType = typeof relationshipTypes.$inferSelect;
export type EpochRow = typeof epochs.$inferSelect;
export type ContextRow = typeof contexts.$inferSelect;

// ─── Personal access tokens (MCP / API clients) ─────────────────────────────

/** "write" implies "read". */
export type ApiTokenScope = "read" | "write";

export const apiTokens = pgTable(
  "api_tokens",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** sha256 (hex) of the token. The token itself is shown once at creation and never stored. */
    tokenHash: text("token_hash").notNull().unique(),
    /** First characters of the token so it can be recognised in the list. */
    prefix: text("prefix").notNull(),
    scope: text("scope").$type<ApiTokenScope>().notNull().default("read"),
    /** Optional restriction: the token can only reach this world. */
    worldId: text("world_id").references(() => worlds.id, { onDelete: "cascade" }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [index("api_tokens_user_idx").on(t.userId)],
);

export type ApiToken = typeof apiTokens.$inferSelect;
