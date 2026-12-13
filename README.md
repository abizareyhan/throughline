# Throughline

A worldbuilding workspace for any genre — cards, maps, canvases, relationship trees, timelines, a
connection graph, wikis, a long-form manuscript editor and installable extensions. Self-hosted, with
no plans or limits. See `SPEC.md` (what it does) and `ARCHITECTURE.md` (how the code fits together).

**Stack:** React Router v8 (framework mode, SSR) · PostgreSQL 17 + Drizzle ORM · Yjs + Hocuspocus
(real-time collaboration) · TipTap v3 · React Flow · Leaflet · Tailwind v4.

## Quick start

Requirements: Node 22.22+ (24 recommended), Docker.

```bash
npm install
npm run db:up      # Postgres (localhost:5433) + RustFS file storage (localhost:9000) in Docker
npm run db:push    # create tables from app/db/schema.ts
npm run db:seed    # demo account + one fully set-up sample world per starter kit
npm run dev        # web on http://localhost:5180 + collab server on ws://localhost:5181
```

Log in with **demo@throughline.local / throughline** (or click “Explore the demo world” on the login
page), or sign up for a fresh account.

Throughline is built for self-hosting: there are no plans, billing or limits. A fresh database (no
accounts yet) opens **/setup** once: name the server, create the admin account and choose who can sign
up (invite only, open, or closed). Admins manage the server at **/admin**: sign-up policy, the demo
login switch, accounts and password resets. The seeded demo account is an admin; turn the demo login
off before exposing a server publicly.

`npm run db:reset` drops everything (database and stored files) and re-seeds.

**Uploaded files** (images, audio, maps…) live in the `storage` service from `docker-compose.yml` (RustFS,
S3-compatible, data in the `throughline-media` volume; web console on http://localhost:9001). The app on
your machine reaches it at `localhost:9000`; an app container on the same Compose network uses
`http://storage:9000`. Any S3-compatible service works (S3, R2, …): point the `S3_*` variables at it.
Without `S3_BUCKET`, files go to the local `UPLOAD_DIR` folder instead. Moving from that folder to the storage
service: `npm run uploads:migrate` (copies every file; safe to re-run).

**Sample worlds.** `npm run db:seed` builds one fully set-up world per starter kit in the demo account;
`npm run db:samples [kit …]` rebuilds just those (all, or e.g. `school scifi`) without touching anything
else. Each sample (`scripts/samples/worlds/*.ts`, written with the small builder in `scripts/samples/lib.ts`)
uses every feature: typed cards with properties, mentions, secrets and tool blocks, an image map, a
real-world map, an indoor floor plan, a timeline, a relation tree with variants, a canvas board, a
dialogue, notes, a Manuscript manuscript, an interactive story (bound stats, items, checks, several endings)
and a published wiki.

## Environment (`.env`)

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgres://throughline:throughline@localhost:5433/throughline` | Postgres connection |
| `SESSION_SECRET` | dev value | Signs session cookies; also authenticates web → collab calls |
| `COLLAB_PORT` / `VITE_COLLAB_URL` | `5181` / `ws://localhost:5181` | Hocuspocus server |
| `S3_ENDPOINT` / `S3_BUCKET` | `http://localhost:9000` / `throughline-media` | Media storage (RustFS from docker-compose, or any S3-compatible service); the bucket is created on first upload |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` / `S3_REGION` | `throughline` / `throughline-secret` / `us-east-1` | Storage credentials (match `RUSTFS_ACCESS_KEY` / `RUSTFS_SECRET_KEY` in `docker-compose.yml`) |
| `UPLOAD_DIR` | `./uploads` | Local media folder, used only when `S3_BUCKET` is unset |
| `PEXELS_API_KEY` | — | Enables Pexels in the Photos tab of every media picker (hidden without a key) |
| `UNSPLASH_ACCESS_KEY` / `UNSPLASH_APP_NAME` | — / `throughline` | Enables Unsplash (photographer + Unsplash credited, download endpoint pinged on import; the app name goes into the credit links' `utm_source`) |
| `THROUGHLINE_DISABLE_OPENVERSE` / `THROUGHLINE_DISABLE_COMMONS` | — | Set to `1` to hide the key-less providers (Openverse, Wikimedia Commons) |
| `SAMPLES_PHOTOS` / `SAMPLES_OFFLINE` / `SAMPLES_PHOTO_PROVIDER` | — | Sample-world imagery: `SAMPLES_PHOTOS=0` uses generated art only, `SAMPLES_OFFLINE=1` uses only `scripts/samples/.cache/`, `SAMPLES_PHOTO_PROVIDER=pexels\|unsplash\|wikimedia` picks the first provider |
| `VITE_MAP_TILES_URL` | `https://tiles.openfreemap.org/planet` | Real-world map vector tiles (OpenMapTiles schema): a TileJSON URL or an XYZ `…/{z}/{x}/{y}.pbf` template (e.g. your own tileserver) |
| `VITE_MAP_GLYPHS_URL` | `https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf` | Label fonts for real-world maps (must serve `Noto Sans Regular/Bold/Italic`, or set `VITE_MAP_FONT_REGULAR/BOLD/ITALIC`) |
| `VITE_MAP_DEM_URL` | AWS Terrain Tiles (terrarium) | Elevation tiles for hillshading; `off` disables hillshade |
| `VITE_MAP_GEOCODER_URL` | `https://photon.komoot.io/api/` | Place search (Photon-compatible) |

## What's inside

| Area | Highlights |
|---|---|
| Workspace | Workspace tabs, each holding its own trail of side-by-side columns (the active tab spells out the trail; drag column borders to resize, widths remembered per document on each device; pin, reorder, duplicate, reopen closed, drag a tab onto the columns to merge trails; saved per user and world), world switcher, ⌘K search & commands, Home with graph + recents + getting-started checklist, Ambience (24 synthesized stations), Help & tutorials |
| World Editor | Type-grouped sidebar, folders, nesting, drag & drop, multi-select, context menus, quick-create |
| Cards | Titled blocks (text, media, map/canvas/timeline/tree/note embeds, tool blocks), `/` menu, `@` mentions, auto-links, on-device entity suggestions, properties incl. card references, types & templates, cover crop, secrets/spoilers, backlinks, version history with diff, share links |
| Maps | Image maps with zones (snapping borders), pins, labels, layers, nested maps, 12 original templates · real-world maps (MapLibre + OpenFreeMap) with 9 original style presets (parchment fantasy, crime-city atlas, blocky voxel, neon night, blueprint…), per-layer visibility/colours, 3D buildings, place search, routes · indoor floor plans with rooms, walls, doors/windows, ~55 furniture stamps, multiple floors and 10 templates |
| Canvas / Relationship trees | React Flow boards with cards, stickies, sections, freehand; family trees with persisted relationship types, variants, auto-layout |
| Timelines / Graph | Custom calendars & eras, ages and events linked to cards; force graph with type clusters and relationship labels |
| Manuscript | Stories, chapters, drafts, notes, focus mode, text effects, per-paragraph audio, publish per chapter, EPUB/PDF/DOCX export, public reader |
| Wiki | Default & Traditional layouts, customization, Unlisted/Public/Password/Invite-only, auto-publish, change list, public site + share pages |
| Tools | Explore/Library/Extensions (sandboxed SDK), Chat (group chats, servers and social feeds — embeddable in cards, the wiki and Manuscript chapters), Dialogue, Conversation, Soundscapes, Trade Routes, Radar Chart, Table, Dictionary, Embed, public tool pages & reviews |
| World settings | Types, Media, Collaboration & invites, Site & domain, Themes, Import (Obsidian/Notion/Docs/Word/World Anvil), Export (Markdown + JSON, Obsidian-compatible), Preferences, Archive |
| Collaboration | Real-time co-editing (Yjs/Hocuspocus) with carets and presence in every editor |
| Starter kits & vocabulary | New worlds start from a kit: Blank, Fantasy, School life & romance, Contemporary, Science fiction, Mystery & crime, Horror, Tabletop campaign or Historical. Each kit brings its own types, properties, templates, relationship types, tools and wording. Add another kit's types later (Types → starter kit button) and rename Card / Wiki / Timeline / Map… per world (World settings → Vocabulary) |
| Links | @mentions open the card in place; ⌘/Ctrl-click adds it to the trail, Shift-click opens it in a new workspace tab (middle-click: in the background); right-click any card link (mentions, auto-links, property chips, backlinks, wiki preview) for Open · Add to trail · Open in new tab · Open in new window · View in wiki · Copy link. Tab keys: ⌥⇧T new · ⌥⇧W close · ⌥⇧R reopen · ⌥⇧, / . previous/next · ⌥1–9 jump |
| Self-hosting | One-time `/setup`, instance settings at `/admin` (server name, sign-up policy, demo login, accounts, password resets); no plans or limits |

## Known gaps

- Email + password sign-in only (no OAuth, no email-based password reset: admins reset passwords at `/admin`).
- Wiki subdomains / custom domains are stored but not routed — sites live at `/wiki/<world-slug>`.
- Edit share links open read-only (the collab server accepts share tokens; the share page has no editor yet).
- Published wiki shows image maps as static images with pins (real-world maps are interactive, floor plans are SVG); timelines, trees and canvases as lists.
- Import skips images inside vaults/.docx; World Anvil import is best effort; no restore from the JSON backup yet.
- Earth calendar has no leap years; canvas has no rotation/rich text; trade-route simulation and soundscape playback aren't saved.
- No desktop app (the web app is installable as a PWA); phone layouts are lightly tested.
- Agent hand-off notes and remaining requests live in `NOTES/`.

## MCP (connect AI agents)

Throughline speaks the [Model Context Protocol](https://modelcontextprotocol.io), so any MCP client — Claude Desktop, Claude Code,
Cursor, your own agent — can read your worlds as structured data and create or edit cards, maps, timelines, trees, canvases,
stories and the wiki. Every change is applied through the collaboration server, so people with the document open see it live.

**1. Create a token.** Account settings → **MCP & API tokens**: pick a name, *Read only* or *Read & write*, all worlds or one
world, and an expiry. The token (`lf_…`) is shown once — copy it. A token acts as you, limited by its scope and by your role in
each world (viewer = read, editor = write content, admin/owner = world settings & wiki). Revoke it there at any time.

**2. Connect a client.**

- **HTTP endpoint** (any client that supports Streamable HTTP): `http://localhost:5180/mcp` with the header
  `Authorization: Bearer lf_…` (stateless; POST only).
- **Claude Code:**
  ```bash
  claude mcp add --transport http throughline http://localhost:5180/mcp --header "Authorization: Bearer lf_…"
  ```
- **Cursor** (`~/.cursor/mcp.json` or `.cursor/mcp.json`):
  ```json
  { "mcpServers": { "throughline": { "url": "http://localhost:5180/mcp", "headers": { "Authorization": "Bearer lf_…" } } } }
  ```
- **Claude Desktop** (Settings → Developer → Edit config → `claude_desktop_config.json`) — uses the stdio entry:
  ```json
  {
    "mcpServers": {
      "throughline": {
        "command": "npm",
        "args": ["run", "--silent", "--prefix", "/absolute/path/to/throughline", "mcp"],
        "env": { "THROUGHLINE_TOKEN": "lf_…" }
      }
    }
  }
  ```
  If `npm` isn't on the app's PATH (nvm), use its absolute path (`which npm`). Add `"THROUGHLINE_URL": "https://lore.example.com"`
  to `env` when Throughline runs on another machine — the script then just relays to that server's `/mcp`.
- **Generic stdio:** `THROUGHLINE_TOKEN=lf_… npm run --silent mcp` in the repo (direct mode reads `.env`: it needs the database, and the
  collab server for live updates). **Inspector:** `npx @modelcontextprotocol/inspector`, transport *Streamable HTTP*, URL above,
  header `Authorization: Bearer lf_…`.

**Tools (77).** Worlds: `list_worlds`, `list_starter_kits`, `get_world` (types, properties, vocabulary, counts…), `create_world`,
`update_world_settings`, `delete_world` · Types: `list_types`, `create_type`, `update_type`, `delete_type`, `add_types_from_kit` ·
Relationship types: `list_/create_/update_/delete_relationship_type` · Folders: `list_/create_/update_/delete_folder` · Documents:
`search_documents`, `list_documents`, `get_document`, `get_documents`, `create_document`, `update_document`, `move_document`,
`archive_document`, `restore_document`, `delete_document` · Cards & notes: `create_card`, `update_card`, `edit_card_blocks`,
`create_note`, `update_note` · Card images: looks (`list_card_looks`, `add_card_look`, `update_card_look`,
`set_primary_card_look`, `remove_card_look`, `set_card_look_period`) and galleries (`list_card_galleries`, `add_gallery_images`,
`update_gallery_image`, `remove_gallery_images`, `reorder_gallery_images`, `set_gallery_options`) · Periods: `list_epochs`,
`edit_epochs` · Maps: `create_map`, `edit_map` (pins, zones/rooms, labels, routes, floors, walls, fixtures, layers
on image, real-world and indoor maps) · `edit_timeline` · `edit_tree` · `edit_canvas` · Manuscript: `list_stories`, `get_story`,
`create_story`, `update_story`, `delete_story`, `create_chapter`, `update_chapter`, `delete_chapter`, `publish_story`,
`unpublish_story` · Interactive stories: `get_story_flow`, `edit_story_flow`, `publish_story_flow`, `unpublish_story_flow` · Wiki:
`get_wiki`, `update_wiki_settings`, `publish_wiki`, `unpublish_wiki` · Media: `list_media`, `import_media_from_url`, `delete_media` ·
Graph: `get_neighbours`, `find_path`, `get_world_graph`. Cards come back structured (type path, properties with card references as
`{id,title}`, text blocks as Markdown and TipTap JSON, links and backlinks); text is written as Markdown where `[[Card Title]]` or
`[[id]]` becomes a mention. Resources: `throughline://worlds`, `throughline://world/{id}`, `throughline://doc/{id}` (Markdown),
`throughline://doc/{id}/json`. Prompts: `summarize_world`, `draft_character`, `expand_card`. Details: `NOTES/mcp.md`.

**Security notes.** Tokens are stored only as SHA-256 hashes; prefer *Read only* and single-world tokens, set an expiry, and revoke
tokens you no longer use (last use is shown). Read-only tokens don't even list write tools. Destructive tools (`delete_*`) are marked
as such for clients that ask before running them; permanent document deletion only works on archived documents and deleting a world
requires its exact name. Expose `/mcp` only over TLS (the same reverse proxy as the app; set `THROUGHLINE_PUBLIC_URL` so links in
results use your public address). `import_media_from_url` (and the card-image tools, which import image links into the media
library) refuses private/loopback addresses unless
`THROUGHLINE_MCP_ALLOW_PRIVATE_URLS=1`.

## Production

```bash
npm run build
npm start          # react-router-serve + collab server
```

Run it behind a reverse proxy (TLS) that forwards both the web port and the collab WebSocket, and set
`VITE_COLLAB_URL` to the public `wss://` address. Everything (database, uploads) stays on your machine;
World settings → Export produces a Markdown + JSON backup of any world.
