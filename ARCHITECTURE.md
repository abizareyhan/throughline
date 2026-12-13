# Throughline architecture (read this before changing code)

## Run it

```bash
npm run db:up        # Postgres 17 in Docker on :5433
npm run db:push      # apply app/db/schema.ts
npm run db:seed      # demo user demo@throughline.local / throughline + one sample world per starter kit (scripts/samples/)
npm run dev          # web on :5180 + collab (Hocuspocus) on :5181
```

React Router **v8** framework mode (SSR). Local docs: `node_modules/react-router/docs/`. v8 notes:
`meta` gets `loaderData` (not `data`); import from `react-router` (no `react-router-dom`).
Route types come from `./+types/<file>` (run `npx react-router typegen` after adding routes).

## Layout

```
app/
  db/schema.ts            Drizzle schema (single source of truth)
  lib/                    server + shared libs (*.server.ts = server only)
    auth.server.ts        sessions, requireUser, requireWorld(request, worldId, minRole)
    world.server.ts       createWorld (default types/tools), createDocument, listDocSummaries
    collab.server.ts      applyDocPatch(docId, {meta?, data?, body?}) — edit live Yjs docs from the server
    links.server.ts       graph edges + backlinks (derived on every collab store)
    publish.server.ts     wiki snapshot → published_documents (the public wiki reads ONLY that table)
    derive.ts             tiptapToText, stripSecrets, deriveLinks, detectEntities (no AI)
    types.ts              shared TS types (PropertyEntry, WikiSettings, ThemeConfig, CalendarPreset…)
    themes.ts / defaults.ts / plans.ts
  collab/
    kinds.ts              Yjs conventions: TEXT_KINDS, COLLECTIONS per kind, META_KEYS
    client.tsx            useCollabDoc, useYCollection, useYMapValue, useYUndo, usePresence
    ydoc.server.ts        seed / patch / derive Y.Docs (server)
  editor/extensions.ts    shared TipTap schema (Node-safe) — mention, docEmbed, toolBlock, secretBlock…
  workspace/
    context.tsx           useWorkspace(): world, role, types, docs, tools, api(), createDoc(), docHref()…
    editor-types.ts       DocEditorProps contract for every editor
  components/ui/          Button, Input/Textarea/Select/Label/Kbd, Overlay (Dialog, Dropdown*, Context*,
                          Popover*, Tooltip, Switch, Tabs*), Icon (lucide by kebab name), cn()
  features/<feature>/     feature code (map, canvas, tree, timeline, graph, manuscript, wiki, tools, world-settings, card)
  routes/                 see app/routes.ts
server/collab.ts          Hocuspocus server (auth, persistence, derive, revisions, auto-publish)
```

## Data model in one paragraph

Everything in a world is a row in `documents` with a `kind`. The **source of truth while editing is
Yjs** (`documents.y_state`); on every debounced store the collab server derives `content` (JSON),
`content_text`, meta columns (title, aliases, properties, cover, type, hidden), recomputes `links`
and snapshots `revisions`. Never write `documents.content` directly for a doc that may be open —
use `applyDocPatch` (server) or the Yjs hooks (client).

## Cards are titled blocks

A card body is an ordered list of blocks in `data.blocks` (collection, `sort` = fractional order):
`{ id, kind: "text"|"media"|"map"|"canvas"|"timeline"|"tree"|"note"|"tool", title, hideTitle?,
hidden?, collapsed?, docId?, data? }`. Each **text** block's rich text lives in its own Yjs
fragment `block:<id>` (use `blockField(id)` from `app/collab/kinds.ts` as the TipTap Collaboration
`field`). map/canvas/timeline/tree/note blocks embed another document by `docId` (render the
feature editor with `embedded`). The derived `documents.content` for a card is
`{ blocks: [...sorted, text blocks include doc: TipTapJSON] }`. Type templates use the same shape.

## Writing an editor

```tsx
import type { DocEditorProps } from "~/workspace/editor-types";
import { useYCollection, useYMapValue, usePresence } from "~/collab/client";

export default function MapEditor({ doc, collab, embedded, readOnly }: DocEditorProps) {
  const pins = useYCollection<Pin>(collab, "pins");       // collection → nested Y.Map<id, Pin>
  const [bg, setBg] = useYMapValue(collab.data, "background", null); // plain value
  pins.set({ id, x, y, label }); pins.update(id, { label }); pins.remove(id);
}
```
- Collections per kind are declared in `app/collab/kinds.ts` (`COLLECTIONS`). If you add one, add it there.
- Item objects must be JSON-serialisable. Link to cards with `cardId` (pins, zones, tree nodes, canvas
  nodes, dialogue `speakerCardId`) and `cardIds: string[]` (timeline items) — `deriveLinks` in
  `app/lib/derive.ts` turns those into graph edges automatically. Items with `hidden: true` are
  removed from the published wiki.
- `readOnly` → no mutations. `embedded` → compact view for card blocks.
- Presence: `usePresence(collab).setLocal("cursor", {x, y})`; `others` gives remote users.

## Temporal mode (periods)

Opt-in per world (`preferences.temporal = { enabled, granularity: "year"|"month"|"day" }`, World settings →
Periods). Periods live in the `epochs` table; all time math is in `app/lib/epochs.ts` (isomorphic): a date is
a fractional year, a period spans [start, end) — an explicit end is inclusive at its precision, no end = until
the next period starts. Tree edges carry `sinceEpochId`/`untilEpochId` (holds from the start of `since`
through the end of `until`; null = open), card properties carry `temporal: [{ sinceEpochId, value }]`
(inherited forward). `deriveLinks` copies both into `links.since_epoch_id`/`until_epoch_id` ("" = none; part
of the key). `worldGraph(…, { atDate })` / `GET …/graph?at=2014-7` filter by date; the World Graph (and each
relation tree, which dims instead of hiding) filters client-side under a time slider. Client code reads `useTemporal()` (`app/features/epochs`).

## Cross-feature conventions

- Drag a document from the sidebar: `dataTransfer` type `application/x-throughline-doc` with JSON
  `{ id, kind, title, typeId }`. Maps/canvas/trees accept drops.
- Open a document: `navigate(ws.docHref(id))`. Create: `ws.createDoc(kind, { typeId, title, open })`.
- Uploads: `POST /api/worlds/:worldId/media` (multipart `file`, optional `tags`) → `{ id, url }`;
  serve at `/media/:id`. Use `<MediaPicker>` from `~/features/world-settings/MediaPicker` when available
  (tabs Gallery · Upload · Photos · Avatars; pass `seed` = card title for avatars).
- Imported images keep their licence in `media.source` (`~/lib/media-source`: provider, author, licence,
  attribution, `creditRequired`). Stock photos (Openverse, Wikimedia Commons, Pexels/Unsplash with a key)
  and DiceBear avatars go through `/api/worlds/:worldId/media/stock` (`~/lib/stock.server`,
  `~/lib/avatars.server`). Anything that shows an image publicly should show `creditOf(source)` when
  `creditRequired` (the wiki does via `mediaCredits()` + `<ImageCredit>`).
- Sample worlds get real imagery from `scripts/samples/imagery-queries.ts` (cached in `scripts/samples/.cache/`).
- API helpers: `ws.api(path, { method, body })` → JSON, toasts errors automatically.
- Styling: dark glass UI. Panels use `glass`/`glass-strong`, text `text-fg`/`text-muted`, borders
  `border-line`, accent `text-accent`/`bg-accent`. Headings `font-heading`. Keep it dense and calm.
- Icons: `<Icon name="map-pin" />` (any lucide name in kebab-case).
- Self-hosted: no plans or limits (`app/lib/plans.ts` always returns the unlimited `SELF_HOSTED` limits).
  First-run setup is `/setup`, instance settings `/admin` (`app/lib/instance.server.ts`).
- All copy, art, icons and sample content in this repo is original to Throughline.
