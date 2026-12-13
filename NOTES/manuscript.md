# Manuscript — notes & requests for the lead

Owner files: `app/routes/manuscript/index.tsx`, `app/routes/manuscript/story.tsx`, `app/routes/api/manuscript.ts`,
`app/routes/public/story.tsx`, `app/features/manuscript/**`. No npm installs (jszip, docx, TipTap pkgs already present).

## Data conventions used
- Draft = `documents.kind "draft"`, `meta { storyId, chapterId, draftName }`, title = draft name. Fragment `"body"`.
- Story note = `documents.kind "note"`, `meta { storyId, chapterId?, anchorText? }` (already hidden from sidebar/wiki).
- `chapters.publishedContent = { doc, draftId, words }` — secret-stripped snapshot (`stripSecrets`). The reader
  (`/read/:slug`) reads ONLY this + `chapters.published`. `stories.published` = link is live; slug is kept on unpublish.
- Story limit: stories across all worlds owned by the world owner vs `limitsFor(ownerPlan).stories` (402 via `LimitError`).

## Requests (core files I don't own)
1. **Doc limit vs story notes** — `createDocument` counts story notes toward the plan's document limit (drafts are
   excluded). Suggest also excluding `kind = "note" AND meta->>'storyId' IS NOT NULL` in `countDocuments` so Free
   users aren't blocked from writing notes.
2. **Draft/note links in backlinks** — `recomputeLinks` derives mention edges from drafts/notes (good for the graph),
   but a card's backlinks will list "Draft 1". Suggest `backlinks()` also return `documents.meta` so the card panel can
   label them "Chapter · Story" and link to `/worlds/:id/manuscript/:storyId` instead of `docHref`.
3. **Opening a draft elsewhere** — search/command palette/backlinks may `navigate(ws.docHref(draftId))`, which renders it
   with `EDITORS.draft` (NoteEditor). Suggest routing `kind === "draft"` (and story notes) to
   `${base}/manuscript/${meta.storyId}` in `docHref`/search results (would need `meta.storyId` in the summary).
4. **Publishing gate (optional)** — Manuscript publishing is allowed on every plan today. To gate it,
   put `publishChapter`/`publishAll` in `app/routes/api/manuscript.ts` behind
   `limitsFor(plan).publicWiki`.
5. **Seed (optional)** — a short original demo story in `scripts/seed.ts` would make Manuscript demo-able on a fresh DB
   (`createStory` + `createChapter` from `app/features/manuscript/manuscript.server.ts`, then `applyDocPatch(draftId, { body })`).

## Known gaps
- Drag-and-drop chapter reordering (up/down buttons + `reorderChapters` intent exist; no DnD UI yet).
- Paragraph-audio icon in the editor is a CSS marker; readers get real play buttons.
- EPUB omits inline images (cover image is embedded); PDF includes them. DOCX skips images and tables are flattened.
- "Match image" background is sampled client-side from the chapter image (same-origin `/media/*` only).
