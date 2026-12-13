# Wiki — notes & requests for the lead

Owner: wiki agent. Files: `app/routes/wiki/preview.tsx`, `app/routes/api/wiki.ts`, `app/routes/public/{wiki-layout,wiki-home,wiki-doc,share}.tsx`, `app/features/wiki/**`.
No new npm dependencies.

## Requests (core files I can't edit)

1. **`app/lib/types.ts` → widen wiki types.** The wiki stores these in `worlds.wiki` today (cast locally as
   `WikiSettingsExt` in `app/features/wiki/theme.ts`):
   - `WikiVisibility = "private" | "unlisted" | "public" | "password" | "invite"`
   - new optional keys: `footer?: string`, `shareImageUrl?: string`, `path?: string`, `colorPreset?: string`, `foldAll?: boolean`
   - cleared keys are sent as `null` (JSON drops `undefined`, and the settings merge would keep the old value) —
     allow `| null` or have the PATCH delete null keys.
2. **`app/routes/api/world-settings.ts`**: validate `wiki.visibility` against the 5 values; gate `"invite"` on
   `limits.privateLinks` (Hobbyist+) like public/password; strip `null` keys on merge. When `autoPublish` is on and
   `hiddenKinds` changes, call `publishWorld` (the public site also filters `hiddenKinds` at read time, so this is
   cosmetic for the diff only).
3. **`app/lib/publish.server.ts`**: please export `snapshot`/`sanitizeStructured` and an `isPublishable(doc, ctx)`
   helper. `app/features/wiki/data.server.ts` (`liveData`, `publishableLive`) currently mirrors that logic for the
   live preview and the "changes since last publish" diff — they must stay in sync.
4. **Auto-publish on archive/hide**: `publishDocument` handles hidden/archived docs correctly, but it's only called
   from the collab store. `PATCH /api/worlds/:id/docs` with `archived`/`hidden` should also call it when
   `wiki.autoPublish` is on, otherwise archived/hidden pages stay live until the next manual publish.
5. **`documents.updated_at`** must be bumped on every collab store — the diff compares it to
   `published_documents.published_at`.
6. **Edit share links**: `/share/:token` is read-only for everyone. Members see "Open in editor"; non-members on an
   edit link get "Log in to edit". Real edit-by-token needs Hocuspocus auth for share tokens (server/collab.ts).

## Assumptions to confirm with other agents
- Timeline dates: `start/end = {year, month?, day?}`, **month 1-based** (falls back to 0-based if out of range).
- Map pins/zones/labels: image-pixel coordinates, top-left origin, `background = {url,width,height}` (matches seed).
- Tree: `nodes/edges` filtered by `activeVariant` when `variantId` is set; canvas nodes `{type: card|text|section|image, cardId?, text?, title?, src?}`.

## Behaviour summary
- Public site reads ONLY `published_documents` (+ `worlds.wiki` settings, world name/icon, owner username, and
  the names of card types that published docs use). Private/never-published → 404. Unlisted/password/invite pages
  send `robots: noindex`.
- Password: `verifyPassword` → signed cookie `lf_wiki` `{[worldId]: sha256(passwordHash)[:20]}`; changing the
  password re-locks. World members bypass password and invite gates.
- In-app preview renders LIVE docs sanitised exactly like a publish (so it's a true preview of the next publish);
  `?page=<docId>` opens a page inside the tab.

## Gaps / later
- Subdomains (`<slug>.throughline.app`) and custom domains aren't routed; the site lives at `/wiki/:slug` (world slug).
  `wiki.subdomain`/`wiki.path` are stored/displayed only.
- No public directory of `"public"` wikis yet.
- Maps on the wiki are static images with clickable pins (no pan/zoom); timelines/trees/canvases render as lists.
