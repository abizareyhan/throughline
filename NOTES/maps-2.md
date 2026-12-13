# Maps 2 — real-world maps (MapLibre) + indoor floor plans

Owner: map agent. Builds on NOTES/maps.md (image maps are unchanged).

## What a map document is now

`data.base` picks the coordinate space of every element (one data model, one discriminator):

| base | elements are in | extra data |
|---|---|---|
| `image` or **missing** (every map made before this change) | background-image pixels, origin top-left | `background = {url,width,height}` |
| `world` | `x = longitude`, `y = latitude` (WGS84) | `worldStyle` (StyleRecipe), `worldCamera` (home view), `worldBounds` (optional pan lock) |
| `indoor` | plan units (40 ≈ 1 m, grid 20), origin top-left | `plan = {width,height,grid,theme}`; every element has `floorId` (missing → first floor) |

Collections (`app/collab/kinds.ts`): `layers, pins, zones, labels` (all bases) + new `paths` (routes on world maps),
`floors`, `walls`, `fixtures` (indoor). Rooms are **zones** with a `floorId`, so room → card links, backlinks,
the zone toolbar and snapping are shared with image maps.

- paths `{ id, layerIds, points: [[lng,lat]…], label, cardId?, color, width (px), dash: solid|dashed|dotted, hidden?, z? }`
- floors `{ id, name, sort, background?: { url, width, height, x, y, scale, opacity } }` (trace an image)
- walls `{ id, floorId, layerIds, points (polyline), closed?, thickness, color?, hidden?, z? }`
- fixtures `{ id, floorId, layerIds, kind, x, y (centre), w, h, rotation°, color?, label?, cardId?, hidden?, z? }`
  — kinds in `app/features/map/indoor/fixtures.tsx` (doors/windows/airlocks are fixtures with `opening: true`).

`deriveLinks` (app/lib/derive.ts) now also reads `paths[].cardId` and `fixtures[].cardId`.
`initialContent("map")` (app/lib/world.server.ts) seeds the new empty collections; `base` is chosen in the editor.

## Editor behaviour

- Empty map (no base, no background) → **chooser**: Image map · Real-world map · Indoor floor plan · Templates
  (tabs: Floor plans / Image maps / Real-world styles). "Image map" continues into the existing template picker
  (its ✕ returns to the chooser).
- `MapEditor.tsx` default export dispatches: `world` → lazy `world/WorldMapEditor` (MapLibre, own chunk);
  `image` / `indoor` → the Leaflet CRS.Simple editor (indoor = virtual "paper" of plan size, no image).
- **Real-world**: OpenFreeMap vector tiles, styles compiled from a recipe (`world/style.ts` — 9 original presets:
  Printed atlas, Parchment fantasy, Crime-city atlas, Neon night city, Blocky voxel, Blueprint, Ink & wash,
  Sci-fi hologram, Clean modern). Style panel: presets, per-group visibility + colours (17 groups incl. hillshade),
  label font/case/size/spacing, road width, coastline ink, 3D buildings, glow, block textures, pixel size, tilt,
  rotation, save/go home view, lock panning. Place search (Photon) with "go & drop a pin". Tools: select V, zones Z,
  routes L, text T, pins P; vertex snapping; right-click menu (a positioned dropdown — MapLibre uses right-drag
  to rotate). Pixelated look = MapLibre `pixelRatio` + CSS `image-rendering: pixelated`; textures/zone patterns are
  generated with `styleimagemissing` → `map.addImage`.
- **Indoor**: Room R (drag rectangle, grid-snapped, optional auto walls, live size in metres), Room (any shape) Z,
  Wall W (click corners, closes on the first point), Door D / Window O (snap onto the nearest wall, take its angle
  and thickness, slide along it when dragged), Furniture S (≈55 original stamps in 8 groups, sticky until Esc),
  Text T, Pins P. Floors bar (add / rename / reorder / delete, trace image with opacity/scale/offset), plan settings
  (theme Paper/Blueprint/Starship/Dungeon, grid, size, auto-walls, wall thickness, "Add floors from a template").
  Moving a room drags its outline walls and the furniture inside (Alt-drag = room only); dragging a room corner
  drags coincident wall corners; ⌘D duplicates furniture; fixtures have rotate/resize handles.
  10 templates (`indoor/templates.ts`): classroom, school hallway, school rooftop, café, apartment, two-storey
  house, office floor, tavern (2 floors), dungeon, starship deck.
- Undo/redo (`useYUndo`), layers, hide-from-wiki, presence cursors (per floor indoors) and the element menus work
  on every base kind.

## Read-only rendering

- Card embeds (`EmbeddedDoc` → MapEditor `embedded`) work for all three bases (world = interactive MapLibre).
- Published wiki (`app/features/wiki/DocView.tsx` MapView): `world` → `WorldMapView` lazy + client-only
  (placeholder during SSR); `indoor` → `indoor/PlanView.tsx` IndoorPlanView (pure SVG, SSR-safe, floor tabs,
  room/pin links); image maps unchanged.

## Files

New: `app/features/map/{BaseChooser,elements}.tsx`, `trail.ts`,
`indoor/{builder.ts,fixtures.tsx,IndoorUI.tsx,PlanLayer.tsx,PlanView.tsx,templates.ts}`,
`world/{config.ts,style.ts,elements.ts,useMapLibre.ts,WorldMapEditor.tsx,WorldMapView.tsx,WorldUI.tsx}`.
Changed: `MapEditor.tsx` (dispatcher + indoor mode; element views moved to `elements.tsx`), `types.ts`,
`TemplatePicker.tsx` (`embedded` prop), `toolbars.tsx` (`noun` prop on ZoneToolbar).
Outside the map folder: `app/collab/kinds.ts` (map collections), `app/lib/derive.ts` (map section),
`app/lib/world.server.ts` (map initialContent), `app/features/wiki/DocView.tsx` (map block), `vite.config.ts`
(`maplibre-gl` in optimizeDeps, `worker.format: "es"`), `package.json` (+ `maplibre-gl@^6`), README env rows.

## Env (README rows added)

`VITE_MAP_TILES_URL`, `VITE_MAP_GLYPHS_URL`, `VITE_MAP_DEM_URL` (`off` disables hillshade), `VITE_MAP_GEOCODER_URL`,
optional `VITE_MAP_FONT_REGULAR/BOLD/ITALIC`. Defaults are key-less public services (OpenFreeMap, AWS Terrain
Tiles, Photon). The maplibre worker is loaded with `?worker&url` + `setWorkerUrl` (works in dev and build).

## Requests for the lead (files I don't own)

1. **`app/lib/publish.server.ts`** — `stripHidden` for maps only drops hidden `pins/zones/labels`. Please add
   `paths`, `walls`, `fixtures` to the list (the wiki renderers already skip hidden items, but the data still ships).
2. **README "What's inside" / "Known gaps"** — the Maps row and "Published wiki shows maps as static images" line
   should mention real-world + indoor maps and interactive published world maps (I only added env rows).
3. **ARCHITECTURE.md** — optional: mention `data.base` in the Data model paragraph.
4. **CSP** (if you add one for production): real-world maps need `connect-src` / `img-src` for
   `tiles.openfreemap.org`, `s3.amazonaws.com` (terrain) and `photon.komoot.io`, and `worker-src blob: 'self'`.

## Follow-ups (round 2): pins glued to the map · themes · 2D / 3D

**Drift bug (pins / labels / zones lagging while panning or zooming) — fixed on every base kind:**
- Image + indoor (Leaflet): the whole annotation overlay (zones SVG, pins, text, zone names, handles, cursors)
  is portalled into a Leaflet pane (`lf-annotations`, inside the map pane), so drags / inertia move it in the
  same frame. Pane-space scale/origin (`lview`) only changes on zoom and is committed synchronously
  (`zoom` / `viewreset` / `zoomanim` → microtask + `flushSync`); zoom animations use the same CSS timing as
  Leaflet. Events on annotations are flagged so Leaflet doesn't also treat them as map clicks / dblclick zooms;
  editable text keeps its own mousedown. Chrome (floating toolbar) stays in container space (`view`).
  The old "forward wheel events" hack is gone (wheel over annotations reaches Leaflet natively).
- Real-world (MapLibre): pins, text, zone names, vertex/midpoint handles, snap marks and collaborator cursors
  are `maplibregl.Marker`s with React portals (`world/MapMarker.tsx`) — positioned by MapLibre in its own
  render loop (terrain-aware, no per-frame React). The drawing draft is a native GeoJSON layer. Map
  mousedown / click / dblclick / contextmenu ignore events that start inside markers. Same in the wiki view.
- Resize: Leaflet `invalidateSize` / MapLibre `resize` via ResizeObserver (split panels, card embeds).

**Themes:** 19 original presets (new: Match world theme, Midnight, Watercolor, Noir, Pastel, Retro arcade,
Treasure map, Topographic, Monochrome, Natural). Toolbar **Theme** button (swatch-book) opens a gallery with
**live thumbnails** of the current view in every preset (rendered one at a time on a hidden MapLibre map,
cached per camera). "Match world theme" (`worldStyle.matchTheme`) derives every colour from the surrounding
`--lf-*` / wiki `--wk-*` variables + light/dark mode at render time (editor, card embeds and wiki) and
follows theme changes; editing a colour turns it into a custom palette. Chooser / template picker backdrops now
use the theme background (readable in light themes). All presets × 2D/3D × themed validate (76/76).

**2D / 3D (real-world):** toolbar toggle + key `3` (editor, card embed, wiki). 3D = pitch ~60° (animated), terrain
from the DEM (`terrain` source, exaggeration 1.35), sky/fog tinted from the palette, extruded buildings,
hillshade forced on. 2D = animated back to flat + north-up, pitch locked, flat buildings, no terrain/sky.
The author's default is saved per map (`data.worldView`); readers toggle locally. Without a DEM
(`VITE_MAP_DEM_URL=off`) 3D degrades to tilt + extrusions + sky (tooltip says so). The old "3D buildings"
style switch was replaced by this toggle.

**3D look for floor plans:** `indoor/IsoPlan.tsx` — tilted axonometric view of the current floor with extruded
walls (cut at doors; windows get sill + lintel), rooms/furniture on the floor, upright room names and raised
pins; drag to orbit/tilt, wheel to zoom, orbit buttons. "3D view" button + key `3` in the indoor editor
(editors, readers, card embeds) and a 2D/3D toggle on the published plan. It's a view mode (editing happens
in 2D); not saved per map.

Measured in the browser (The Cinder Coast, card-linked pin with avatar vs background image, per frame):
pan 0.00 px drift (image moved 90×40 px); animated wheel zoom in (566→951 px) max 0.41 px; zoom out max
0.24 px; pin size stays 1.00–1.06× during the 250 ms animation. (During zoom the whole annotation layer gets
Leaflet's own `leaflet-zoom-animated` transform — the exact transition the image overlay uses — and pins /
zone names counter-scale via `--lf-zs`.)

Also verified (Ashen Reach, reseeded): "The Coast, on a Real Map" — 8 overlays, all `maplibregl-marker`s with
MapLibre-set transforms; key `3` switches 2D → 3D (terrain source attribution appears) and back; Theme gallery
shows all 19 presets with live snapshot thumbnails filling in progressively. "The Drowned Vaults of Old Varr" —
key `3` shows the 3D plan (165 extruded faces, room names), floor tabs still usable. Wiki preview of the real
map: MapLibre canvas + 8 markers + 2D/3D button, saved style and home camera.

New files: `world/MapMarker.tsx`, `indoor/IsoPlan.tsx`. Changed: `useLeafletMap.ts`, `MapEditor.tsx`,
`elements.tsx`, `world/{style,useMapLibre,WorldMapEditor,WorldMapView,WorldUI}.tsx|ts`, `indoor/PlanView.tsx`,
`BaseChooser.tsx`, `TemplatePicker.tsx`.

## Verified in the browser (demo world)

- Seeded image map "The Cinder Coast" renders unchanged (background, pins, zone, labels, toolbar).
- New map → chooser → Real-world → preset picker → MapLibre map (OpenFreeMap tiles, hillshade); Photon
  search flies to a place; save home view; pins / zones / routes / text with toolbars; right-click menu;
  live preset switching (parchment, crime-city, neon glow, voxel = pixelRatio ⅓ + pixelated + textures);
  everything persists after a reload; card map block embed; wiki preview renders it client-side.
- New map → Indoor: room drag (grid snap + auto walls), door on a wall, furniture stamps, walls, plan settings,
  "Add floors from a template" (Tavern → 2 new floor tabs), floor switching, room → card link shows up in
  `/api/…/backlinks` outgoing links, ⌘Z / ⇧⌘Z; wiki preview shows the SVG plan with floor tabs.
- All 9 presets × variants pass the MapLibre style-spec validator; indoor SVG server-renders cleanly.
- Test documents left in the demo world: two maps titled "New Map" (one world, one indoor).

## Known gaps

- Only the glyph fonts on the tile server are available for base-map labels (OpenFreeMap: Noto Sans Regular /
  Bold / Italic); "serif-ish" presets use italics/caps/spacing instead. Element text uses the editor's web fonts.
- Changing a map's base kind after elements exist is not offered (the chooser only shows on empty maps).
- Zone/route drags on world maps move by a constant lng/lat offset (shapes stretch slightly across large
  latitude changes). No vertex snapping to base-map features (roads, coastlines).
- No pmtiles protocol yet (use a TileJSON/XYZ server). Hillshade tiles are AWS Terrain Tiles (public dataset).
- Indoor: walls are drawn as thick strokes (no true wall-join geometry / wall areas); door swing side is
  flipped with rotate 180; no dimension lines beyond the live room size readout.
