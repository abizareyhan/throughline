import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  // ─── Marketing ────────────────────────────────────────────────────────
  index("routes/marketing/landing.tsx"),
  route("tools", "routes/marketing/tools-directory.tsx"),
  route("t/:slug", "routes/marketing/tool-page.tsx"),

  // ─── Auth & account ───────────────────────────────────────────────────
  route("login", "routes/auth/login.tsx"),
  route("signup", "routes/auth/signup.tsx"),
  route("logout", "routes/auth/logout.tsx"),
  route("account", "routes/account.tsx"),
  route("invite/:token", "routes/invite.tsx"),
  route("setup", "routes/setup.tsx"),
  route("admin", "routes/admin.tsx"),

  // ─── Worlds & workspace ───────────────────────────────────────────────
  route("worlds", "routes/worlds/index.tsx"),
  route("worlds/:worldId", "routes/workspace/layout.tsx", [
    index("routes/workspace/home.tsx"),
    route("editor", "routes/workspace/editor-layout.tsx", [
      index("routes/workspace/editor-empty.tsx"),
      route(":docId", "routes/workspace/doc.tsx"),
    ]),
    route("manuscript", "routes/manuscript/index.tsx"),
    route("manuscript/:storyId", "routes/manuscript/story.tsx"),
    route("tools", "routes/tools/index.tsx"),
    route("tools/extension/:toolId", "routes/tools/extension-editor.tsx"),
    route("wiki", "routes/wiki/preview.tsx"),
  ]),

  // ─── API / resource routes ────────────────────────────────────────────
  route("api/worlds", "routes/api/worlds.ts"),
  route("api/docs/:docId/yjs", "routes/api/doc-yjs.ts"),
  route("api/worlds/:worldId/docs", "routes/api/docs.ts"),
  route("api/worlds/:worldId/folders", "routes/api/folders.ts"),
  route("api/worlds/:worldId/types", "routes/api/types.ts"),
  route("api/worlds/:worldId/relationships", "routes/api/relationships.ts"),
  route("api/worlds/:worldId/epochs", "routes/api/epochs.ts"),
  route("api/worlds/:worldId/contexts", "routes/api/contexts.ts"),
  route("api/worlds/:worldId/timeline-events", "routes/api/timeline-events.ts"),
  route("api/worlds/:worldId/settings", "routes/api/world-settings.ts"),
  route("api/worlds/:worldId/media", "routes/api/media.ts"),
  route("api/worlds/:worldId/media/stock", "routes/api/media-stock.ts"),
  route("api/worlds/:worldId/search", "routes/api/search.ts"),
  route("api/worlds/:worldId/graph", "routes/api/graph.ts"),
  route("api/worlds/:worldId/graph-presets", "routes/api/graph-presets.ts"),
  route("api/worlds/:worldId/backlinks/:docId", "routes/api/backlinks.ts"),
  route("api/worlds/:worldId/revisions/:docId", "routes/api/revisions.ts"),
  route("api/worlds/:worldId/entities", "routes/api/entities.ts"),
  route("api/worlds/:worldId/export", "routes/api/export.ts"),
  route("api/worlds/:worldId/import", "routes/api/import.ts"),
  route("api/worlds/:worldId/members", "routes/api/members.ts"),
  route("api/worlds/:worldId/workspace", "routes/api/workspace.ts"),
  route("api/worlds/:worldId/wiki", "routes/api/wiki.ts"),
  route("api/worlds/:worldId/manuscript", "routes/api/manuscript.ts"),
  route("api/worlds/:worldId/tools", "routes/api/tools.ts"),
  route("api/worlds/:worldId/share", "routes/api/share.ts"),
  route("media/:mediaId", "routes/api/media-file.ts"),
  route("favicon.ico", "routes/api/favicon.ts"),
  route("api/locale", "routes/api/locale.ts"),
  route("mcp", "routes/mcp.ts"),

  // ─── Public: wiki, stories, share links ───────────────────────────────
  layout("routes/public/wiki-layout.tsx", [
    route("wiki/:slug", "routes/public/wiki-home.tsx"),
    route("wiki/:slug/stories", "routes/public/wiki-stories.tsx"),
    route("wiki/:slug/:docId", "routes/public/wiki-doc.tsx"),
  ]),
  route("read/:slug", "routes/public/story.tsx"),
  route("play/:slug", "routes/public/play.tsx"),
  route("api/play/:slug", "routes/api/play.ts"),
  route("share/:token", "routes/public/share.tsx"),
] satisfies RouteConfig;
