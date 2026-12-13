# MCP server — design, files & notes

Owner: MCP agent. Area: `app/features/mcp/**`, `app/routes/mcp.ts`, `scripts/mcp-stdio.ts`.
User-facing setup lives in README → “MCP (connect AI agents)”.

## What it is

One MCP server (official `@modelcontextprotocol/sdk` 1.x, `McpServer`) exposed two ways:

| Transport | Where | Notes |
|---|---|---|
| Streamable HTTP | `POST /mcp` (resource route `app/routes/mcp.ts` → `features/mcp/http.server.ts`) | **Stateless**: every POST builds a fresh server + `WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })`. `GET`/`DELETE` → 405 (no standalone SSE stream, no sessions), `OPTIONS` → CORS preflight. |
| stdio | `npm run --silent mcp` (`scripts/mcp-stdio.ts`) | **direct** (default): same process talks to Postgres (`.env`) and, for writes, to the collab server on `COLLAB_PORT`. **proxy**: with `THROUGHLINE_URL` it only relays stdio ⇄ `<url>/mcp` (for a Throughline on another machine). All logs go to stderr. |

Both call `createMcpServer(ctx)` (`features/mcp/server.server.ts`) → one tool registry (`ALL_TOOLS`), resources, prompts.

## Auth — personal access tokens

- Table `api_tokens` (appended to `app/db/schema.ts`): `id, user_id, name, token_hash (sha256), prefix, scope (read|write), world_id?, last_used_at, expires_at, created_at`.
  The token (`lf_` + 40 chars) is shown once; only the hash is stored. `last_used_at` is written at most once a minute per token.
- Managed in **Account settings → MCP & API tokens** (`features/mcp/TokensSection.tsx`; `account.tsx` loader/action call
  `listApiTokens` / `tokenAction` from `features/mcp/tokens.server.ts`): create (name, scope, one world or all, expiry 30/90/365 days or never) → token shown once with a Copy button → list → revoke.
- HTTP: `Authorization: Bearer lf_…` (no cookies are accepted, so no CSRF surface; CORS is `*`). stdio: `THROUGHLINE_TOKEN`.
- **Every call** goes through `worldFor` / `docFor` (`features/mcp/context.server.ts`): the token's world restriction, the token scope
  (write tools call `assertWrite`; read-scope tokens don't even *see* write tools in `tools/list`), and the user's live world role —
  viewer = read, editor = content writes (cards, maps, types, folders, Manuscript, media — same as `app/routes/api/*.ts`), admin/owner = world
  settings, vocabulary, wiki settings/publish; owner = `delete_world`.

## How writes stay live

Every document change goes through `applyDocPatch` (`app/lib/collab.server.ts`) → collab server `POST /internal/apply` → Hocuspocus
direct connection → `applyPatch` on the live Y.Doc, so anyone with the document open sees it immediately; the direct connection's
`disconnect()` stores **immediately** (debounce 0), so `persist()` (derive content/contentText, recompute links, revisions, auto-publish)
has finished before the tool returns — reads right after a write are consistent. If the collab server is down, the offline path patches
`y_state` in the DB. `patchDoc` (features/mcp/write.server.ts) additionally re-applies auto-publish (the offline path doesn't).
Column-only fields (folder, parent, sort, archived) are written like `PATCH /api/worlds/:id/docs`.

To make fine-grained live edits possible, `DocPatch` (`app/collab/ydoc.server.ts`) got three **additive** options:

- `mergeItems` — with `data`, shallow-merge each collection item into the existing one (partial updates of a pin, block, scene…).
- `removeItems` — `{ pins: [id…] }` deletes single collection items (previously only a full `replaceData` could).
- `fragments` — `{ "scene:<id>": tiptapJson, … }` replaces single rich-text fragments. Cards are one `body`
  document: card tools edit a section view of it (`sortedBlocks` = `docToBlocks`) and write the body back.

Gallery tools rewrite only their own block's `data` (a `mergeItems` block patch). Look tools patch `meta` (`appearances`, `coverTemporal`,
`coverUrl`, `coverFocus`); the offline path (`applyOffline` in `app/lib/collab.server.ts`) mirrors those into `documents.meta` the same
way the collab server's store does, so looks survive a collab outage.

So `edit_card_blocks` touches only the blocks it names (other collaborators' carets/text are untouched), maps/timelines/trees/canvases
upsert single elements, and story-flow scenes get their text via `scene:<id>` fragments. Whole-card replacement (`update_card
markdownMode: "replace"`) still uses the existing `blocks` patch.

Brand-new documents are created with the existing `createDocument` (templates, type properties) and then filled through `applyDocPatch`,
so content/links are derived by the same code as the editor.

## Reads

`features/mcp/read.server.ts`: `worldOverview` (vocabulary via `resolveTerms`, types with properties/template blocks/card counts,
relationship types, folders, stories, wiki status, counts, recent), `loadTypes` (id / name / plural / path `Character/Student`),
`serializeDoc` (cards: type path, properties with card refs resolved to `{id,title}`, blocks as Markdown **and** TipTap JSON, embeds,
media and gallery data, cover + looks summary; other kinds: structured content with card refs resolved; links + backlinks from the `links` table), `docMarkdown`
(resources). Markdown ⇄ TipTap reuses `features/world-settings/markdown.ts` (the importer/exporter): `[[Card Title]]`, `[[Title|label]]`
and `[[id]]` become mention nodes (resolved by `Names` in `util.server.ts`: id → exact title/alias, cards first); unresolved names are
kept as text and reported in `warnings`.

Reads come from the DB (derived columns). Documents that a *human* is editing right now can lag by the collab debounce (≤ 6 s).

## Tools (77)

| Area | Tools |
|---|---|
| Worlds | `list_worlds`, `list_starter_kits`, `get_world`, `create_world`, `update_world_settings` (name, description, genres, icon, slug, theme preset/config, preferences, vocabulary, calendar presets), `delete_world` |
| Types | `list_types`, `create_type`, `update_type` (properties replace/add/remove, template blocks, parent, settings; syncs cards via `syncProps`), `delete_type`, `add_types_from_kit` |
| Relationship types | `list_relationship_types`, `create_relationship_type`, `update_relationship_type`, `delete_relationship_type` |
| Folders | `list_folders`, `create_folder`, `update_folder`, `delete_folder` |
| Documents | `search_documents` (FTS + ranking + snippets, paginated), `list_documents` (kind / type incl. subtypes / folder / parent / title / archived, paginated), `get_document`, `get_documents` (≤25), `create_document` (map, canvas, tree, timeline, graph, dialogue, note), `update_document` (title, icon, aliases, hidden), `move_document`, `archive_document`, `restore_document`, `delete_document` (archived only) |
| Cards & notes | `create_card` (type, aliases, properties by name, Markdown sections fill template blocks, cover, folder, parent), `update_card` (title, type re-sync, aliases, properties, per period `temporalProperties`, per context `contexts` / `contextProperties`, cover, icon, hidden, folder/parent, Markdown append/replace), `edit_card_blocks` (add text/media/embed, update/append, remove, move — one live patch), `create_note`, `update_note` |
| Card images | Looks (a card's cover images; stored as `meta.appearances` + `coverTemporal`, always via `app/lib/looks.ts` — `looksOf` to read, `normalizeLooks` to write `appearances`/`coverTemporal`/`coverUrl`/`coverFocus` together): `list_card_looks`, `add_card_look`, `update_card_look` (label, image, focal point), `set_primary_card_look`, `remove_card_look` (drops its period rules), `set_card_look_period` (which look shows from a period or date on; `clear`). Gallery blocks (`kind: "gallery"`, defaults via `app/lib/gallery.ts`): `list_card_galleries`, `add_gallery_images` (creates a gallery at the end of the card when it has none, or with `newGallery`), `update_gallery_image` (caption, alt, focal point, image), `remove_gallery_images`, `reorder_gallery_images`, `set_gallery_options` (layout, columns 0–6, gap, aspect, fit, captions). Looks/images are referenced by id, label (looks) or 1-based position; galleries by block id or title. http(s) image links are imported into the media library first (same download guard as `import_media_from_url`) unless `keepExternal`; `/media/<id>` must belong to the world (or the bundled library). `update_card coverUrl` also goes through looks (replaces the primary look's image; null clears all looks). |
| Periods | `list_epochs`, `edit_epochs` |
| Contexts | `list_contexts`, `edit_contexts` (create / rename / recolour / merge / remove). Values live on card properties (`PropertyEntry.contexts`, see `NOTES/property-contexts.md`); `get_document` shows a card's `contexts` and each property's `overTime` / `contexts`. |
| Maps | `create_map` (image with auto-detected size / world with camera + style preset / indoor blank or template), `edit_map` (pins, zones, rooms, labels, paths, floors, walls, fixtures, layers; settings; remove) |
| Timelines | `edit_timeline` (events, ages, lanes, calendar, granularity, remove) |
| Relationship trees | `edit_tree` (people by card or name, relationships by type name — inverse names flip direction, variants, notes, auto-placement or `autoLayout` with `features/tree/layout.ts`) |
| Canvases | `edit_canvas` (card/text/section/image nodes, edges; edges auto-add card nodes) |
| Manuscript | `list_stories`, `get_story` (chapter Markdown), `create_story` (with chapters), `update_story`, `delete_story`, `create_chapter`, `update_chapter` (replace/append current draft), `delete_chapter`, `publish_story`, `unpublish_story` |
| Interactive stories | `get_story_flow`, `edit_story_flow` (scenes with Markdown text, choices with effects/conditions/checks — variables, scenes and cards may be given by name; `convert: true`), `publish_story_flow`, `unpublish_story_flow` |
| Wiki | `get_wiki`, `update_wiki_settings`, `publish_wiki`, `unpublish_wiki` |
| Media | `list_media`, `import_media_from_url` (server-side download, 25 MB cap, SSRF guard, image size stored; `importFromUrl` / `imageUrlFor` in `tools/media.server.ts` are reused by the card-image tools), `delete_media` |
| Graph | `get_neighbours`, `find_path` (BFS shortest path with link kinds/labels), `get_world_graph` |

Every tool: zod input, `outputSchema` (loose object documenting top-level keys), `structuredContent` + a JSON text block,
annotations (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint` for tools that may download from the web — `openWorld` in `defineTool`). Tool errors are MCP tool errors (`isError`) with a human message.

**Resources:** `throughline://worlds`, `throughline://world/{worldId}` (overview JSON, listable), `throughline://doc/{docId}` (Markdown),
`throughline://doc/{docId}/json`. **Prompts:** `summarize_world`, `draft_character` (type fields + existing cast + instructions),
`expand_card`.

## Files

- `app/features/mcp/` — `context.server.ts` (ctx, guards, `ToolError`), `tokens.server.ts`, `registry.server.ts` (defineTool/registerTools),
  `util.server.ts` (Names, Markdown, pagination, URLs), `read.server.ts`, `write.server.ts` (patchDoc, properties by name, block ops),
  `image.server.ts` (PNG/JPEG/GIF/WebP/SVG size), `resources.server.ts` (resources + prompts), `server.server.ts`, `http.server.ts`,
  `TokensSection.tsx`, `tools/*.server.ts` (`tools/images.server.ts` = looks + galleries).
- `app/routes/mcp.ts`, `scripts/mcp-stdio.ts`.

## Touched outside my area (all additive)

- `app/db/schema.ts` — `api_tokens` table + `ApiToken`, `ApiTokenScope` types (appended; `npm run db:push`).
- `app/collab/ydoc.server.ts` — `DocPatch.mergeItems / removeItems / fragments` + `setData(…, merge)`.
- `app/routes.ts` — `route("mcp", "routes/mcp.ts")`.
- `app/lib/collab.server.ts` — `applyOffline` also writes `meta.coverFocus` / `appearances` / `coverTemporal` (as `server/collab.ts` does).
- `app/routes/account.tsx` — imports, loader fields (`tokens`, `tokenWorlds`, `mcpUrl`), action intents `token-create`/`token-revoke`, `<TokensSection>`.
- `package.json` — dependency `@modelcontextprotocol/sdk`, script `mcp`.
- `README.md` — “MCP (connect AI agents)” section.

## Env

`THROUGHLINE_PUBLIC_URL` — absolute origin used in links (`url`, `absoluteUrl`, public reader/wiki URLs); defaults to the request origin
(`X-Forwarded-Proto/Host` honoured) or `http://localhost:5180` for stdio. `THROUGHLINE_MCP_ALLOW_PRIVATE_URLS=1` lets
`import_media_from_url` fetch private/loopback addresses (off by default). stdio: `THROUGHLINE_TOKEN`, optional `THROUGHLINE_URL`.

## Known gaps / ideas

- No OAuth (MCP authorization spec): clients that only support OAuth for remote servers (e.g. claude.ai custom connectors) can't use
  the HTTP endpoint directly — use the stdio entry (proxy mode) or a client that accepts a bearer header.
- Stateless HTTP: no server→client notifications/streaming (progress, list-changed); every request re-authenticates.
- Reads of documents a human is typing in can lag ≤ 6 s (collab debounce); writes are always applied to the live doc.
- Not exposed yet: members/invites, share links, revisions/restore, tools installation & Extensions, dialogue/soundscape/trade-route
  editing (readable via `get_document`), Manuscript drafts/notes management, calendar editing beyond presets, per-block translations (i18n).
- `import_media_from_url` resolves DNS then fetches (a DNS-rebinding window exists); run behind an egress-restricted network if that matters.
- Map element validation is shape-level (e.g. fixture `kind` isn't checked against the fixture catalogue).
