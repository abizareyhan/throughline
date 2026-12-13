# Map editor — notes for the lead

Owner: map agent. Code lives in `app/features/map/**` (default export `MapEditor.tsx`).
No core files were modified. Nothing needs to change for the editor to work; items below are
requests / FYIs.

## Data model (unchanged collections: layers, pins, zones, labels)

- `data.background = { url, width, height }` (image pixels; y grows downward).
- pins `{ id, layerIds, x, y, label, cardId?, childMapId?, icon, color, size: "sm"|"md"|"lg", hidden?, z? }`
- zones `{ id, layerIds, points: [[x,y],…], label, cardId?, color, opacity, pattern: "none"|"hatch"|"dots"|"cross", labelStyle?: { font, size, color, outline, outlineWidth, rotation }, hidden?, z? }`
- labels `{ id, layerIds, x, y (centre), text, font, size ("sm"|"md"|"lg" or number), color, bold, italic, rotation, w?, h?, hidden?, z? }`
- `z` (optional number) = stacking order within an element kind (Bring forward/back…).
- Legacy `layerId` (seed data) is still read; the editor writes `layerIds` and drops `layerId` when an
  element's layers are edited. An element with no (existing) layers is always visible.
- Text size presets are relative to the image: px = preset × max(width, height) / 1600
  (sm 18 · md 28 · lg 44) so presets look the same on any background resolution.
- Swapping the background to an image of a different size rescales every annotation proportionally.

Confirmed with NOTES/wiki.md: the wiki agent's assumptions (image-pixel coords, top-left origin,
`background = {url,width,height}`) match this model. For a faithful static render the wiki should
also honour `layerIds`/`layerId` + layer `visible`, `hidden`, `z` order and `labelStyle`.

## Requests (optional, lead-owned files)

1. **Broken lucide names (lucide-react 1.45)** — these fall back to the circle icon:
   `trash-2` (use `trash`) in `app/workspace/Panel.tsx`, `app/workspace/Sidebar.tsx`;
   `building-2` (use `building`) and `waves` (use `waves-horizontal`) in `ICON_CHOICES`
   (`app/components/ui/Icon.tsx`).
2. **Map label fonts on the public wiki** — the editor lazy-loads extra display faces with a
   React 19 hoisted `<link>` (`MAP_FONT_HREF` in `app/features/map/types.ts`: Cinzel, IM Fell English,
   Uncial Antiqua, Pirata One, Orbitron, Special Elite). If the wiki renders maps, import that
   constant (or add the same families to `root.tsx`) so zone/text labels keep their face.
3. **Default map title** — `DEFAULT_TITLES.map` in `app/lib/world.server.ts` is "Untitled map".
   Child maps created from a pin are titled "<Pin name> map".
4. `DOC_MIME` is duplicated in `app/features/map/types.ts` to avoid importing the (large) Sidebar
   module into the lazily loaded map chunk. If you move `DOC_MIME` to a tiny shared module
   (e.g. `app/workspace/dnd.ts`), I'll switch the import.

## Behaviour notes

- Leaflet (`CRS.Simple`) only draws the background and handles pan/zoom; zones/pins/text/handles
  are React-rendered in screen space from the Leaflet view (smooth zoom animation mirrored via
  `zoomanim`). Leaflet is dynamically imported inside an effect — nothing map-related runs in SSR.
- Pins: in the editor a click selects (toolbar has Open), clicking an already-selected linked pin or
  double-clicking opens it, ⌘/Ctrl-click opens beside (`usePanels().open(id, { split: true })`).
  In read-only / embedded views a click opens the card (or the child map when no card is linked).
- Nested maps: pin toolbar "Link a child map" / "New child map"; the pin shows a map badge; the
  child shows a breadcrumb trail (session trail, else parents found through `submap` backlinks).
- `@geoman-io/leaflet-geoman-free` is NOT used (custom drawing/snapping integrates better with Yjs);
  the dependency can be removed if nobody else needs it.
