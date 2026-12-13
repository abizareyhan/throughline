# Canvas & Relationship trees — notes for the lead

Owner: canvas/tree agent. Files: `app/features/canvas/**`, `app/features/tree/**`.
No new npm dependencies (React Flow v12 already installed; ink smoothing and the tree
auto-layout are hand-written — no tldraw, no perfect-freehand, no dagre, no d3-force).

## Data conventions (please keep in mind for derive / export / import)

### Canvas (`nodes`, `edges`, `strokes`)
- node: `{ id, type: "card"|"image"|"text"|"section", x, y, w?, h?, cardId?, src?, text?, color?, title?,
  parentId?, z?, sticky?, fontSize?, fit?: "cover"|"contain" }`
  - **Children of a section (`parentId`) store x/y relative to the section's top-left.**
  - `cardId` may point at any document kind (maps/trees dropped from the sidebar show as doc tiles).
  - text: `sticky: true` = sticky note (color = paper), `false` = plain text (color = text colour).
    Legacy items without `sticky` are treated as sticky when `color` is set (matches the seed).
- edge: `{ id, source, target, label?, color?, style?: "solid"|"dashed"|"dotted", arrow?: "none"|"end"|"both",
  sourceHandle?, targetHandle? }` — handles are `"t"|"r"|"b"|"l"`; unset = auto-picked facing sides.
- stroke: `{ id, points: [[x, y, pressure], …], color, width }` (flow coordinates).
- Viewport is per user in localStorage (`lf:canvas-viewport:<docId>`); `data.viewport` in the seed is ignored.

### Relationship tree (`nodes`, `edges`, `variants`, `strokes`, `texts`)
- node `{ id, x, y, name, cardId, variantId, deceased }` — `name` is kept as a fallback when linked.
- edge `{ id, source, target, label, lineStyle, variantId, relationshipTypeId?, sourceHandle?, targetHandle? }`
  - `label` is always the relationship name (kept in sync when a type is renamed) → graph edges keep working.
  - Edges without `relationshipTypeId` whose label matches a world type's name are *displayed* with that
    type's colour/icon/direction (no write) — so seeded "Ally"/"Mentor"/"Rival" edges pick up the seeded types.
- `strokes[]` and `texts[]` carry an optional `variantId` (annotations are per variant).
  `texts[]`: `{ id, x, y, text, color?, fontSize?, w?, variantId? }`.
- Items whose `variantId` doesn't exist are shown in the first variant. A default variant is created
  on first open (origin `lf-init`, not undoable).
- Plain data key `edgeShape: "curved"|"step"|"straight"` (shared display setting).
- Plain data key `layoutSpacing: { x, y }` — auto-arrange gap multipliers (0.5–2.5, default 1), shared so
  every editor and the MCP tool arrange alike. Label chips always keep their room on top of it.
- The seed's `data.activeVariant` is ignored — the active variant is per user (localStorage).

## Requests (core files I can't edit)

1. **Icon names that don't exist in the installed lucide-react** (they render the fallback circle):
   `trash-2` (only `Trash` exists), `box-select` (now `square-dashed`), `file-plus-2` (`file-plus`).
   Core files using `trash-2`: e.g. `app/workspace/Panel.tsx` ("Delete"). Suggest mapping renamed
   names in `components/ui/Icon.tsx` (alias table) so every feature is safe.
2. **`structuredText` (derive.ts) for search**: please include canvas `text` / section `title` / edge
   `label`, tree node `name`, tree `texts[].text` and edge `label`, if not already.
3. **Export/Import round-trip**: canvas children positions are parent-relative (see above); relationship
   types are world-level rows (`relationship_types`) — include them in the JSON export/import.
4. `ICON_CHOICES` (components/ui/Icon.tsx) is used by the relationship-type icon picker — fine as is;
   if you prune it, keep a few relationship-ish icons (heart, crown, swords, handshake, baby, skull).
5. Public wiki / share views: `EmbeddedDoc`/`EditorBody` with `readOnly` work for both editors (no
   mutations, no tool chrome). A static (no-collab) renderer from `documents.content` is not built.

## Known gaps
- Canvas: no rotation, no free "group" object separate from sections (grouping = section frame),
  no text formatting beyond size/colour, eraser removes strokes only (not nodes).
- Find images searches world uploads + the bundled library only (no third-party web search, by design).
- Tree: auto-layout (`tree/layout.ts`, shared with the MCP `edit_tree` tool) picks an arrangement per
  connected group — layered generations when ≥ half the relations are parent→child (partners count
  half), radial around a dominant hub, organic (stress majorization) for peer webs; the menu can force
  one. Classification is heuristic (peer relationships — spouse/sibling/ally/rival or types without a
  distinct inverse — share a rank); a group is one arrangement even if it mixes a family and a web;
  no manual "generation" constraints; groups are lined up in a row, not packed.
- Tree overlap handling (`tree/overlap.ts`): lines sharing a card side get spread attachment points
  (ordered by where they go; duplicate relationships between two people run parallel); label chips slide
  along their line to the spot nearest the middle that covers no card or other chip (placed once per
  microtask, selected edge first). Radial/web arrangements push cards off lines that run under them.
  Still open: in layered trees a line spanning several generations can pass under a card in between
  (no dummy-node routing); chips don't avoid other lines, only cards and chips.
