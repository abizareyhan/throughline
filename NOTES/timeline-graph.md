# Timelines & World Graph — notes for the lead

Owner files: `app/features/timeline/**`, `app/features/graph/**`. No new npm deps.

## Requests (core files)

1. **Expose world calendar presets to the client** (blocks "Save as world preset").
   `worlds.calendar_presets` is not in `WorkspaceData`, and `routes/api/world-settings.ts` has no loader.
   Please add `calendarPresets: world.calendarPresets` to `data.world` in `app/routes/workspace/layout.tsx`
   and `calendarPresets: CalendarPreset[]` to `WorkspaceData["world"]` in `app/workspace/context.tsx`.
   `useCalendarPresets()` (TimelineSettings.tsx) already reads `ws.world.calendarPresets`. Until it
   exists, the save button stays disabled so a PATCH can't overwrite presets the client can't see
   (for example the seeded "Reach Reckoning"). Saving needs the admin role (the settings API enforces it).

2. **Graph placements** — `worldGraph()` in `app/lib/links.server.ts` returns only card nodes and drops any
   edge whose source isn't a card. Map, timeline and dialogue placements originate from the map/timeline
   doc, so `placements=1` only adds card↔card canvas edges today. Suggestion: when
   `includePlacements`, also return the `map | canvas | timeline | dialogue` docs as nodes (same shape,
   `kind` set). `WorldGraph` already groups non-card nodes under "Documents" with kind icons.

3. **Card editor** — render the "In timelines" section with
   `import { TimelineAppearances } from "~/features/timeline/TimelineAppearances"` (default export too):
   `<TimelineAppearances cardId={doc.id} />`. It fetches backlinks (kind `timeline`), then each timeline doc.

## Data conventions (timeline docs)

- `data.calendar`: a full `CalendarPreset` object (null means Generic 12×30). `data.granularity`:
  `"year" | "month" | "day" | "hour"`, the default date precision for new items.
- Items `{ id, type: "event"|"age", title, description, start, end?, color, icon, imageUrl?, cardIds, hidden?, laneId? }`.
  Dates are `{ year, month?, day?, hour? }`. **Month and day are 1-based, hour is 0-based, year is absolute.**
  In eras mode the stored year is absolute (era 1 starts at 0) and the era-relative year appears only in the UI.
- Lanes `{ id, name, sort }`. Items whose `laneId` is missing or unknown sit on the main line.
- `app/features/timeline/calendar.ts` (`Cal`) is isomorphic: `new Cal(calendar).format(date)`. Reuse it
  for wiki, export or import formatting.
- Earth calendar ignores leap years.
- Presence field: `timelineCursor: { pos }` (pos is in fractional years).

## Graph view documents

- `data.filters`: `{ hiddenTypes: string[], hideIsolated?: boolean }`. Group keys are a root type id,
  `"__untyped"` or `"__docs"`.
- `data.settings`: `{ layout, layoutParams, presetId, labels, trees, placements, mentions, temporalPosition, temporalSpeed }`.
  `linkDistance` / `charge` are legacy: they seed the Organic layout's settings when it has none of its own.
- Pinned node positions are per user in localStorage (`lf:graph-pins:<worldId|graphDocId>:<userId>`). The home
  graph's settings and filters are per user in localStorage too.

## Layouts & presets

- `app/features/graph/layouts.ts` defines every layout (`LAYOUTS`): its icon, labels, `mode` and settings schema.
  Force layouts (`organic`, `spread`, `clusters`) shape the live d3 simulation, and cards can be dragged and pinned.
  Fixed layouts (`focus`, `ring`, `hierarchy`, `columns`, `timeline`) compute every card's position. The graph glides
  the cards there and holds them (dragging is off). `timeline` is offered only in temporal worlds.
- Each layout keeps its own settings in `settings.layoutParams[layout]`, so switching layouts keeps your tweaks.
  `paramsFor()` fills defaults and clamps stored values, so a new setting needs only a schema entry.
- `LayoutPanel.tsx` builds its settings UI from the schema (range, toggle, choice, card picker, relationship picker).
- World presets are stored in `worlds.preferences.graphPresets` (`GraphPreset` in `app/lib/types.ts`) and edited with
  `POST | PATCH | DELETE /api/worlds/:id/graph-presets` (editor role). Every graph in the world lists them: the home
  graph and graph view documents. A preset stores the layout, its settings, the display toggles and the filters.
  The graph marks the preset "edited" once any of those differ from what was saved.
- The timeline layout dates a card by its earliest visible item on the world's timeline documents
  (`GET /api/worlds/:id/graph?dates=1` → `cardDates`, `cardTimelineDates()` in `app/lib/links.server.ts`), then by
  the earliest start of its period-bound links. Its "Dates from" setting picks either source or both. The layout is
  offered when the world has periods or at least one timeline document.
- Dependency: `d3-force` (collision / x / y forces). It is the same engine force-graph uses internally.

## Hover card

- `app/features/graph/HoverCard.tsx` is an opaque themed panel beside the pointer. It replaces force-graph's
  built-in `nodeLabel` tooltip (translucent). It shows the cover, the type, the title and properties, plus
  "as of {date}" while the time slider is set.
- The properties are chosen per type in World settings → Types → Properties (speech-bubble toggle, inherited
  properties too), stored as `types.settings.graphTooltip: string[]` (property ids). A type without a choice uses
  its nearest ancestor's choice, else the card's first 4 filled-in properties. Chosen ones show up to 8, in the
  card's property order.
- The value shown is the one at the slider's date. With no date set in a temporal world, it is the latest or the
  baseline value, following the type's "temporal display" setting (as on the card itself).
- The graph always loads properties now (`/graph?props=1`).

