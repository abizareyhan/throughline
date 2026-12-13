# Tools — notes & requests (tools agent)

## What exists
- Extensions tab `/worlds/:worldId/tools` — one searchable list ("On in this world" / "Available")
  with a per-world switch on each row, plus a "Build your own" section listing your own drafts.
  There is no store: no ratings, no install counts, no reviews, no curated sections, no suggestion
  inbox and no review queue. Self-hosted software has no marketplace to rank things in.
- Extensions editor `/worlds/:worldId/tools/extension/:toolId` — code editor, live sandboxed preview,
  preview data inspector, SDK docs, publish. Publishing marks the extension `published` immediately;
  `status` is only `draft | published`.
- APIs: `/api/worlds/:worldId/tools` (GET catalog / `?id=` / `?mine=1`; POST intents install,
  uninstall, create-tool, save-tool, submit-tool, unpublish-tool, delete-tool).
- Public `/tools` and `/t/:slug` — reference pages with interactive previews and a description.
- Editors: Chat (`features/tools/chat/`), Dialogue (Graph · Script · Walk), Soundscape, Trade Routes,
  SandboxToolEditor (dispatches built-in tool views by slug: table, embed, dictionary; otherwise runs the
  Extensions tool in an iframe).
- `TOOL_BLOCKS`: `radar-chart`.
- **Removed (2026-09-13):** 5e Character Sheet, 5e Stat Block, Dice Pool / Percentile / Narrative / 2d6
  Moves sheets (the whole `sheet` doc kind), 3D Model Viewer and Homebrew Codex. `REMOVED_TOOL_SLUGS` in
  `catalog.ts`; `ensureCatalog()` deletes their catalog rows (installs + reviews cascade). Documents made
  with them are kept but no longer open (tool docs show a "removed" notice; `sheet` docs have no editor).

## Chat (doc kind `chat`)
- Data (`chat/types.ts`): `settings` (skin messenger | server | feed, name, povId, theme, accent, receipts,
  showTimes) + collections `members` (optionally `cardId`), `channels` (server) and `messages` (one list:
  `parentId` = feed comment, `replyToId`, `reactions`, `likedBy`, `status`, `deleted`, `hidden`, `kind`
  text | system | day).
- `ChatView` is data-only (no workspace) and shared by the editor, the wiki (`WikiChat` in DocView), the
  Manuscript reader (`render.tsx`), and the public tool page. Files: `types.ts` (model + helpers), `looks.ts`
  (per-skin colour presets: messenger Leaf/Bubble/Aurora/Sky/Ink, server Midnight/Plum/Grove, feed
  Gallery/Pulse/Reel/Commons; light/dark, accent, bubble colours, wallpaper), `parts.tsx` (rich text,
  media grid/carousel, voice/file/location/link/call/poll/contact), `MessengerView` / `ServerView` /
  `FeedView` (feed layouts: photo, timeline, video; profile pages), `ChatEditor` (composer, hover actions,
  click-to-select) and `Inspector` (screen / person / message panels — every field is editable there).
- v2 fields are all optional (old chats still load): members `guest`, `verified`, `bot`, `status`,
  `statusText`, `bio`, `followers`, `following`; channels `category`, `type`, `unread`, `mentions`,
  `voiceIds`; messages `attachments[]`, `attach`, `aspect`, `reactionExtra`, `comments`, `shares`,
  `reposts`, `views`, `saves`, `quoteId`, `location`, `audio`, `sponsored`, `authorLiked`, `pinned`,
  `starred`, `forwarded`, `thread`; settings `looks`, `clock`, `battery`, `subtitle`, `unread`,
  `typingIds`, `pinnedId`, `feedLayout`, `stories`, `profileId`. Counts are totals you set (e.g. 1.2K
  likes) on top of the members who liked/reacted.
- Links: members with `cardId` → link kind `chat` ("In chats" backlinks, "chats in" graph edges).
- Wiki: publishable kind; `sanitizeChat` drops hidden messages (and comments on hidden posts).
- Manuscript: Side panel → World → Chats → "Insert into chapter" adds a `docEmbed` node (live node view in the
  editor). `publishChapter` / `exportPayload` freeze chats into `attrs.chat` (`inlineChats`,
  `chat/snapshot.server.ts`); the reader renders them with `ChatView`, EPUB/PDF/DOCX as a transcript.
- Samples: `w.chat({...})` in `scripts/samples/lib.ts`; every sample world has one.
- Not yet: translations of chat text, an MCP `edit_chat` tool (chats are readable via MCP and creatable empty).
- Extra built-in tools are upserted by `ensureCatalog()` in `app/features/tools/catalog.server.ts`
  (DEFAULT_TOOLS untouched). No new npm deps.

## Requests for the lead / other owners
1. **FYI: dev optimizer is stale for `marked`.** `vite.config.ts` lists `marked` in
   `optimizeDeps.include`, but the running server's optimizer metadata doesn't contain it, so any
   *client* import of `marked` gets 504 "Outdated Optimize Dep" until the dev server restarts.
   Tools no longer import `marked` on the client (the Homebrew Codex has its own escape-first
   markdown renderer), so nothing of mine needs the restart — but other client code would.
2. **QuickCreate (`app/workspace/QuickCreate.tsx`)** — several tools share a docKind
   (`tool`: table, embed, model-viewer, dictionary, homebrew-codex and every Extensions tool;
   `sheet`: 5 sheet tools; `dialogue`: dialogue + conversation). Please key tiles by
   `${kind}:${toolId}` (duplicate React keys today) and pass a title per tool:
   `DOC_TITLE_BY_SLUG[slug]` from `~/features/tools/catalog` (or `tool.name` for runtime
   "sandbox"), e.g. `create(r.kind, { toolId, title })`.
3. **Catalog completeness** — call `ensureCatalog()` (from `~/features/tools/catalog.server`)
   wherever `ensureBuiltinTools()` runs (workspace layout loader / seed) so extra tools exist
   before anyone opens the Tools tab. It is idempotent and cheap after the first call.
4. **`deriveLinks` (`app/lib/derive.ts`)** — graph edges for tool data:
   tradeRoutes `markets[*].cardId`; tool docs: dictionary `entries[].cardId`, table
   `rows[].cells[colId]` where `columns[].type === "card"`. A generic "any `cardId` found anywhere
   in content" walk for kinds `tool`/`tradeRoutes` would cover it.
5. **`structuredText`** only walks object-of-objects. Tool docs keep arrays under plain keys
   (`rows`, `entries`, `data`), sheets use flat keys, the codex stores `markdown` — none are
   searchable yet. Suggest recursing arrays/objects and collecting strings under keys like
   name/title/word/gloss/text/line/label/markdown (plus string table cells), capped in length.
6. **Card editor (card agent)** — render tool blocks from `TOOL_BLOCKS[slug]`:
   `{ Component, initialData, defaultTitle, icon, name }`. `onChange(next)` receives the whole
   data object; keep the `tool` key. Offer a block only if `ws.tools.some(t => t.slug === slug)`.
7. **Media upload (world-settings agent)** — Embed uses PDFs/audio/video via `MediaPicker accept="any"`;
   please allow them.
8. **Public wiki (wiki agent)** — data-only renderers usable without collab: `WalkPlayer`
   (`~/features/tools/dialogue/shared`), `ChatView` (`~/features/tools/chat/ChatView`) and
   `TOOL_BLOCKS[slug].Component` with `readOnly`.
9. **Auth pages** — please honour `?redirectTo=` on `/signup` and `/login`
   ("Use <tool> — free" and "Sign in to leave a review" rely on it).
10. **Landing footer chips** — link to `/t/dialogue`, `/t/chat`, `/t/trade-routes`, `/t/soundscapes`.

## Behaviour notes
- Uninstalling keeps documents. Kind `tool` documents of an uninstalled tool open read-only with
  a "Reinstall" banner; dialogue/soundscape/tradeRoutes/sheet documents stay editable.
- Tool-kind and sheet docs store plain keys in `data` (last writer wins per key); editors read the
  latest Y value at write time so rapid edits don't overwrite each other.
- Trade Routes simulation and Soundscape playback are local per viewer (deterministic sim; nothing
  is written to Yjs while the clock runs).
- Extensions iframes: `sandbox="allow-scripts"` (opaque origin) + CSP `connect-src 'none'`; SDK calls
  go through postMessage, data limited to 1 MB. The 3D viewer loads `<model-viewer>` from jsDelivr.
- Suggestions from the Tools tab append to `NOTES/tool-suggestions.json`.
