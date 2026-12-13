# Interactive stories — design, data model & notes for the lead

Owner: story agent. Area: `app/features/story/**`, `app/features/manuscript/**`, `app/routes/manuscript/*`,
`app/routes/api/manuscript.ts`, `app/routes/api/play.ts`, `app/routes/public/story.tsx`, `app/routes/public/play.tsx`.

## The idea in one paragraph

An interactive story is a **format of a Manuscript story** (`stories.format = "interactive"`), so authors keep
one shelf, covers, chapters, publishing and the public link. Its content lives in **one collaborative
Y.Doc** (a `documents` row of kind `storyflow`, `meta.storyId` set, hidden from the sidebar/search/wiki).
A **pure, deterministic engine** (`engine.ts`) plays it — the in-app playtest and the public player
(`/play/:slug`) run the same code on the same data. Card-bound stats read the world's card property as
their starting value, and each playthrough changes only the reader's copy, so the wiki stays canon.

## Modes

| Mode | Where | What |
|---|---|---|
| Wiki | `/wiki/<world>` (unchanged) | the canonical world |
| Creation | Manuscript → an interactive story (`/worlds/:id/manuscript/:storyId`) | **Map** (React Flow scene graph, chapter lanes, auto-layout, minimap), **Write** (TipTap on the scene's own fragment, Manuscript look, `@` mentions, `{{variable}}` tokens, conditional text), right **Inspector** (scene settings, choices, conditions & effects builders, variables, live issues). Presence avatars on scenes; collaborative carets in the text; undo/redo for structure. |
| Playtest | the **Playtest** tab of the same workspace | the public player on the *live* story with a debug HUD: hidden choices shown with ✓/✗ condition explanations, editable variables, jump to any scene, "play from here", rewind, reader-view toggle |
| Play (public) | `/play/:slug` (`/read/:slug` forwards there once the interactive version is published) | cover → Begin/Continue; book-like flow (each scene appended, your choice echoed, dice results, change chips); toasts “+2 Oren's trust”; drawers: character sheet (meters with portraits, inventory), codex (cards revealed so far with *this playthrough's* property values, “was …”), path map (fog of war), endings collection, 3 save slots + autosave, “read my path as a book” (+ print), rewind (Backspace), keys 1–9, mobile-friendly |

## Data model

**Schema (added):**
- `stories.format` (`linear` | `interactive`, default `linear`), `stories.flow_doc_id`,
  `stories.published_flow` (jsonb — the sanitised snapshot the public player reads), `stories.flow_published_at`.
- `story_choice_stats (story_id, key, count)` — anonymous aggregate counts (`<choiceId>`, `ending:<sceneId>`,
  `start`). No user id, no IP, no timestamps. Only recorded when the author enables “Show what other readers chose”.

**Story-flow Y.Doc** (`COLLECTIONS.storyflow = ["scenes","choices","variables"]` in `app/collab/kinds.ts`):
- `data.scenes[id]` `{ id, chapterId, title, x, y, ending?: {kind: good|bad|neutral|continue, title}, onEnter: Effect[], timer?: {seconds, choiceId}, note? }`
- `data.choices[id]` `{ id, sceneId, sort, kind: choice|check|input|auto, label, target, conditions?, showWhenLocked?, lockedHint?, effects, once?, check?: {varId, formula: d20|2d6|chance|threshold, dc, failTarget, failEffects}, input?: {varId, placeholder, maxLength} }`
- `data.variables[id]` `{ id, name, kind: number|boolean|text|enum, initial, min, max, options, visible, group, display: value|bar|hearts, cardId?, bind?: {cardId, propId}, description }`
- `data.settings` `{ startSceneId, allowRewind, showOdds, autoReveal, choiceStats }`
- Scene text: XmlFragment `scene:<sceneId>` (same idea as card blocks), shared TipTap schema **plus** the
  `storyCondition` node (`app/features/story/schema.ts`, Node-safe) = “conditional text”.
- Chapters are **not** duplicated in the Y.Doc: `scene.chapterId` points at Manuscript `chapters` rows, so chapter
  order/titles have one source of truth (interactive chapters are created without drafts).
- Conditions: `{mode: all|any, items: (Condition|Group)[]}`, refs `var | prop (card property) | visited | chose | item | revealed | ending (earlier run)`.
- Effects: `set`, `add` (clamped to min/max; booleans flip), `setProp` (a card property, reader's copy),
  `reveal` (codex), `give` / `take` (Item cards → inventory).

**Engine** (`app/features/story/engine.ts`, no React/DOM): `makeContext`, `initialState`, `availableChoices`,
`choose`, `applyEffects`, `evaluate`/`explain`, `interpolate` (`{{Var}}`, `{{Card.Property}}`, `{{Card}}`),
`renderDoc` (tokens + conditional sections), `checkOdds`, sessions (`sessionChoose`, `sessionRewind`,
`serializeSession`/`deserializeSession`) and `replayStates` — a playthrough stores its origin (seed, start,
start vars) so earlier scenes re-render exactly as they were read (seeded mulberry32 RNG). Auto redirects
chain up to 25 hops. Self-test: `npx tsx app/features/story/engine.selftest.ts` (11 checks incl. the demo).

**Publishing** (`flow.server.ts › publishFlow`): the editor's browser sends its live graph (so the last
keystrokes aren't lost to the collab debounce); the server shape-checks it (fallback: stored `y_state`), then
`stripSecrets` every scene, drops author notes, and snapshots **only cards that pass `isPublishable`** (hidden
cards / hidden types / archived excluded; card-reference values pointing at such cards removed). Card
summaries use `sanitizeCardBlocks`. `/play/:slug` reads only `stories.published_flow`. The codex works even
when the wiki is private (only cards referenced by the story, under the same visibility rules); a card links
to the wiki only if it's actually published there.

## Files

- `app/features/story/` — `types.ts`, `engine.ts`, `describe.ts`, `validate.ts`, `refs.ts`, `schema.ts`,
  `meta.ts`, `demo.ts` (original demo content), `demo.server.ts` (seeding), `flow.server.ts`, `model.ts`
  (Yjs hooks), `ui.tsx` (workspace context), `InteractiveWorkspace.tsx`, `SceneGraph.tsx`, `editor.tsx`,
  `Inspector.tsx`, `builders.tsx`, `VariablesPanel.tsx`, `Playtest.tsx`, `FlowPublishPanel.tsx`,
  `Player.tsx`, `PlayerDrawers.tsx`, `PlayPage.tsx`, `storage.ts`, `story.css`, `engine.selftest.ts`.
- Manuscript: `manuscript.server.ts` (format, draft-less chapters, `convertToInteractive`, exported `ensurePublicSlug`,
  deletes the flow doc with the story), `types.ts`, `StoriesShelf.tsx` (format picker, badge, “Make
  interactive…”, “Play published”), `editor/useQuillEditor.ts` (`field` + extra `extensions` options).
- Routes: `routes/manuscript/story.tsx` (client-only lazy `InteractiveWorkspace`), `routes/api/manuscript.ts` (intents
  `publishFlow`, `unpublishFlow`, `convertToInteractive`, `GET ?flowCards=1`), `routes/api/play.ts`,
  `routes/public/play.tsx`, `routes/public/story.tsx` (forward).
- `scripts/seed-story.ts` — adds/replaces the demo story in the existing demo world (no reset needed).

## Touched outside my area (all additive)

- `app/db/schema.ts` — 4 columns on `stories`, new table `story_choice_stats`.
- `app/collab/kinds.ts` — `COLLECTIONS.storyflow`.
- `app/routes.ts` — `play/:slug`, `api/play/:slug`.
- `app/lib/world.server.ts` — `HIDDEN_KINDS` includes `"storyflow"` (cast: it isn't in `DocKind`).
- `app/routes/api/search.ts` — excludes `storyflow` docs like drafts.
- `scripts/seed.ts` — one import + one clearly separated call (`seedInteractiveDemo`) after `publishWorld`.

## Requests for the lead

1. **`DocKind`** — consider adding `"storyflow"` to the union in `schema.ts`; I cast (`"storyflow" as string as DocKind`) in `flow.server.ts`, `world.server.ts`, `search.ts`.
2. **`routes/workspace/doc.tsx`** — redirect `kind === "storyflow"` (with `meta.storyId`) to `/worlds/:id/manuscript/:storyId`, like drafts, in case one is ever opened by id (backlinks / recents).
3. **Export (`api/export.ts`)** — storyflow rows export only the structure (`content` has no scene text). `graphFromRow()` in `flow.server.ts` returns the full graph if you want it in the JSON backup.
4. **Graph edges (optional)** — `deriveLinks` ignores `storyflow`; mentions/`cardId`s in scenes could become edges (like drafts) if you want stories in the world graph.
5. **Plans** — interactive stories count as stories (same quota); the flow doc doesn't count toward the document limit (`meta.storyId` is set). Publishing isn't plan-gated (same as linear Manuscript).
6. Revision history isn't exposed for story flows (the collab server derives `content = data.toJSON()`; scene text lives in `y_state`). The TipTap editor has per-session undo; structure has undo/redo.

## Demo

`npm run db:seed` / `db:reset` include “The Crossing at Low Tide” (2 chapters, 12 scenes): branching, an
item (Ember Astrolabe) that unlocks a greyed-out choice, reader input (your name, interpolated), a d20
**Nerve** check with success/failure scenes, **Oren's trust** bound to a new `Trust` property on Oren's card,
Grayharrow's `Status`/`Ruler` changed by the story (reader's copy), an auto redirect that depends on trust,
conditional text, a milestone and three endings. On the running DB it was added with
`npx tsx scripts/seed-story.ts` (world id unchanged: `uijtyxy1cjdw`).

## Known gaps

- Conditional text has no “otherwise” branch (use two sections with opposite conditions).
- No per-reader accounts: saves/endings live in the reader's browser (localStorage).
- Timed decisions keep running while a drawer is open.
- Playtest uses reader-visible cards only (hidden cards behave as missing, like for readers) — deliberate.
- Auto-layout is a simple layered layout (BFS columns, chapter lanes), not an optimal edge-crossing solver.
- Story flows have no version history UI and no EPUB/PDF export (the linear exporter covers manuscripts).
- Choice stats are anonymous but unauthenticated increments (could be spammed; harmless counters).

## Follow-up: discoverability & auto-arrange

User-facing guide: `NOTES/stories-guide.md` (also in the in-app Help panel → “Interactive stories”).

**Where stories now show up**
- Workspace **Home** → “Stories” card (`app/features/story/HomeStories.tsx`): every story with Live/Draft,
  Play/Read (public page), Edit, plus “Interactive story” / “Manuscript” buttons (→ `/manuscript?new=…`).
- **Manuscript shelf**: cyan “Interactive” ribbon on covers, “New interactive story” header button, a big
  highlighted tile, and an empty state offering both kinds; `?new=interactive|linear` deep-links the dialog.
- **⌘K**: “New interactive story”, “New story (manuscript)”, “Open <story>”, “Play/Read <story>”
  (`StoryCommands.tsx`, one line in `CommandPalette.tsx`).
- **First-time guide** in the interactive workspace (`StoryTour.tsx`, 5 steps: Map → Write → Inspector →
  Playtest → Publish, each switching to that view); reopen with the compass button in the header.
- **Public wiki**: “Stories” link in the header nav, a Stories section on the home (both layouts),
  `/wiki/:slug/stories` (index with covers, blurbs, scenes/endings or chapters/reading time, Play/Read, OG
  tags), and **Appears in** on every page a story features (interactive: cards in the published snapshot;
  manuscripts: @mentions in published chapters). Data: `app/features/story/public.server.ts`, added to the
  wiki model as `model.stories` (published data only). Components: `app/features/story/WikiStories.tsx`.

**Auto-arrange** — `app/lib/graph-layout.ts` wraps `@dagrejs/dagre` (new dependency, added to
`optimizeDeps`): layered layout, DFS from the start node breaks cycles (start always first; loops reported
as back edges and laid out reversed), edges inserted in choice order (a node's choices stay together),
optional clusters. Used by:
- **Dialogue** (`DialogueEditor.tsx`): “Auto-arrange” + direction toggle (→ left-to-right / ↓ top-to-bottom,
  remembered), one undo step, fit view; back edges drawn dashed with a wider smoothstep detour.
- **Story scene map** (`SceneGraph.tsx › autoLayout`): same engine, left-to-right, each chapter a cluster so
  lanes stay contiguous, real measured node sizes.
- Canvas / relation trees not changed (the tree already has its own family layout; canvas boards are
  free-form).

**Touched outside my area this round:** `app/routes/workspace/home.tsx` (1 import + `<HomeStories/>`),
`app/workspace/CommandPalette.tsx` (1 import + `<StoryCommands/>`), `app/workspace/HelpButton.tsx` (tutorial +
what's-new line), `app/features/wiki/{model.ts,data.server.ts,Home.tsx,DocView.tsx}` (optional `stories` on
the model, header link, home section, Appears in), `app/features/tools/DialogueEditor.tsx` (auto-arrange),
`app/routes.ts` (`wiki/:slug/stories`), `vite.config.ts` (optimizeDeps), `package.json` (`@dagrejs/dagre`).
The in-app wiki preview doesn't load stories (public model only).

## Follow-up: multi-language stories

Full model and behaviour: `NOTES/i18n.md` → “Manuscript + interactive stories”. In short:
- **Schema (appended)**: `stories.i18n` `{ <lang>: { title, subtitle, description } }`, `chapters.i18n`
  `{ <lang>: { title } }` (applied with `ALTER TABLE … ADD COLUMN IF NOT EXISTS`).
- **Y.Doc**: `body@<lang>` (drafts), `scene:<id>@<lang>` (scenes), `scene.i18n.<lang> = { title, endingTitle }`,
  `choice.i18n.<lang> = { label, lockedHint, placeholder }`, `variable.i18n.<lang> = { name, description, group }`.
- **Published**: `published_content.i18n.<lang> = { doc, words }`, `published_flow.i18n.<lang>` (FlowTranslation);
  graph items carry no `i18n`. `localizeFlow()` (`app/features/story/i18n.ts`) gives the player a same-shape graph.
- **Readers**: `?lang=` → `lf_wiki_lang` cookie → Accept-Language → world default; switcher, fallbacks, hreflang.
- **New files**: `app/features/story/{i18n.ts,ReaderLang.tsx,useFlowText.ts}`, `app/i18n/{en,id}/story.ts`.
- **Self-test**: `npx tsx app/features/story/engine.selftest.ts` (12 checks; the new one covers `localizeFlow`).
- **Touched outside my area**: `app/db/schema.ts` (2 appended columns), `app/i18n/{en,id}/index.ts` (`story` namespace),
  `app/features/wiki/*` only imported (not edited).
