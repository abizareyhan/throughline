# World settings / Import / Export — notes for the lead

Owner: world-settings agent. Files: `app/features/world-settings/**`, `app/routes/api/export.ts`,
`app/routes/api/import.ts`.

## Dependency added
- `mammoth` (npm) — .docx → Markdown for Word / Google Docs / Manuscript import (server only).
  It's in `package.json` dependencies now via `npm install mammoth`.

## Requests (core files I don't own)

1. **Slug change API** — `PATCH /api/worlds/:id/settings` should accept `{ slug }`: validate
   `^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$`, check uniqueness, update `worlds.slug`. The Site & domain
   "Claim" button already sends `{ slug, wiki: { subdomain } }`; today only `wiki.subdomain` is
   stored and the UI shows it as "reserved". Also the availability check does
   `HEAD /wiki/<slug>` and treats **404 as available** — please make the public wiki route return
   404 for unknown slugs (and ideally a cheap `GET /api/slug-available?slug=` endpoint instead).
2. **Google Fonts URL bug** — `googleFontsHref()` in `app/lib/themes.ts` requests
   `ital,wght@0,400;…;1,700` for every family. Families without an italic axis (Cinzel, Lexend,
   …) make Google return **HTTP 400 for the whole stylesheet**, so presets like *Ember Hall*
   (Cinzel) lose both theme fonts. Suggest `:wght@400;500;600;700` only, or a per-family axis map.
   (The Theme section loads its own previews with `wght@400;700`, so previews are fine.)
3. **Community themes** — `themes` table exists but has no API; Explore shows `THEME_PRESETS`
   only. If wanted: `GET/POST /api/themes` (list public, publish current world theme).
4. **Take down wiki** — Site & domain → "Take down" sends `PATCH settings { wiki: { visibility:
   "private" } }`. Please make sure the public wiki (and `published_documents`) honour
   `visibility === "private"` (or clear the snapshot / `wikiPublishedAt` on that transition).
5. **Types POST sort** — new types get `sort: Date.now() % 100000`; I immediately re-send
   `intent: "reorder"` for the siblings, but `max(sort)+1` in the API would be cleaner.
6. **Leave world** — members `DELETE` requires admin, so editors/viewers can't leave a world
   themselves. Suggest allowing `DELETE { userId: <self> }` for any non-owner member.
7. **Per-document export** — available now: `GET /api/worlds/:id/export?doc=<docId>` downloads
   one document as Obsidian-flavoured Markdown. Could be wired into the document "More" menu.
8. **Import writes columns directly** — `createDocument` doesn't accept `contentText` / `coverUrl`,
   so after creating a brand-new (never opened, no `y_state`) document the import route sets
   `content`, `content_text`, `properties`, `cover_url` directly, then calls `recomputeLinks`.
   Safe per ARCHITECTURE (no live Yjs doc yet), but an optional `contentText` param on
   `createDocument` would make that explicit.
9. **Export role** — export requires `editor` (it contains GM-only secrets). Change if viewers
   should be able to export.
10. **World settings section switching feels slow** — `useWorldInfo().open()` changes the
    `?world-settings=` search param, which is a navigation, so React Router re-runs every matched
    loader (incl. the heavy workspace layout loader) before the URL/section updates. Under dev
    load, clicks in the left rail took seconds to take effect. Suggest `shouldRevalidate` on the
    workspace layout/child routes returning `false` when only `world-settings` changed (or keep the
    section in state + `history.replaceState`).
11. FYI (not from world-settings code): the console shows a hydration mismatch on relative times
    ("55 minutes ago") in the Home "Recent" list, and a "script tag while rendering React
    component" warning.

## Behaviour summary
- **Types**: tree with search, drag-reorder (siblings; dragging a leaf onto a row under another
  root moves it there), add type/subtype, rename (double-click / menu), move to, delete (confirm,
  shows affected card counts). Editor: icon (all lucide icons searchable) + colour; Properties
  (all 9 kinds, select options, card/cards target types, drag reorder, Save / Save & sync);
  Template (text/media/map/canvas/timeline/tree/note blocks, subtype inherits parent template
  until customised); Settings (orientation, show on wiki, group name, parent type, delete).
- **Contexts** (`ContextSection.tsx`): the world's property contexts (Public, Private…) — add, rename,
  recolour, reorder, merge into another, delete (confirm). Shows how many cards use each
  (`GET contexts?usage=1`). Cards also create them on the fly. See `NOTES/property-contexts.md`.
- **Media**: uploads vs bundled library, kind + tag filters, search, storage bar, drag & drop
  anywhere in the section (per-file upload with errors), preview dialog with rename, tags, copy
  link, delete.
- **Collaboration**: members + roles (Studio-gated per `rolesEnabled`), invite link (copy), pending
  invites (copy link / revoke), seat usage notice.
- **Import**: server parses (`multipart intent=parse`) → review table → `commit`. Obsidian zip/md
  (frontmatter, `[[links]]`, `%%comments%%`, `==highlight==`), Notion zip (id suffixes stripped,
  property lines → properties), .docx via mammoth, World Anvil JSON (BBCode → Markdown, template →
  type), Manuscript (splits on H1 into notes). `##` headings become a card's sections (headings in its body). Links
  resolve to imported cards first, then existing ones. Plan doc limits stop the import politely.
- **Export**: `vault/` Markdown (type folders or user folders, unique file names so `[[links]]`
  resolve, YAML frontmatter, Obsidian callouts for GM blocks, Manuscript chapters), `throughline.json`
  full backup (incl. archived docs, stories/chapters, periods and contexts), `vault/_media/` with relative links in
  "Complete". Streams the zip.

## Known gaps
- Import doesn't bring in vault attachments/images (embedded images are dropped); World Anvil
  support is heuristic; no JSON *restore* from `throughline.json` yet (natural next step).
- Custom domain has no DNS verification / TLS (self-hosted build).
