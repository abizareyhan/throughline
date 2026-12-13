# Throughline — product spec

A worldbuilding workspace for any genre: typed entries, maps, canvases, relationship trees,
timelines, a connection graph, a publishable wiki, a long-form manuscript editor and installable
extensions. Self-hosted, with no plans or limits.

This document describes what Throughline does and why. `ARCHITECTURE.md` covers how the code is
arranged; `README.md` covers running it.

---

## 1. Scope

A worldbuilding workspace. Worlds contain **documents**:
Cards (wiki entries), Maps, Canvases, Relationship trees, Timelines, plus documents produced by
installable **Tools** (Dialogue, Trade Routes, Audio/soundscapes, 5e character sheet, Homebrewery…).
Everything can be published as a **Wiki**; long-form writing lives in **Manuscript**.

### 1.1 App shell
- Top bar: logo button (opens worlds sidebar / account), **world switcher chip** (icon + name +
  chevron → World settings panel), **browser-like tabs** (World, New tab, …, `+`), right side:
  Install App, Ambience (ambient audio), clock (click → clock face), help `?`.
- **New tab** page: chips `World · Wiki · Manuscript · Tools · Import your work · More` + big
  "Search <World>" omnibox.
- **World home** (per world): greeting ("Back at it"), recent-document chips, "World Editor"
  card, full-bleed **connection graph** background ("Nothing to map yet" empty state), settings cog
  on right edge (graph settings).
- Theme = full-screen blurred background image + dotted grid + frosted-glass panels + grain.
- Worlds list page ("Where to?") with world tiles + "New world".
- Account: username, email, sign-in methods, subscription, storage usage, language, use case,
  delete account. OpenDyslexic override.

### 1.2 World Editor
- Left sidebar (resizable, collapsible): search documents, filter & sort, new folder, collapse.
  Tree grouped by **type folders** (e.g. "Places & Locations", "People & Figures", "Factions &
  Orders", "Artifacts & Lore") with nested cards; custom folders; drag & drop; right-click menus.
  Bottom: quick-create buttons (Card, Map, Canvas, Timeline, Relationship tree, More).
- Empty editor: big quick-create icons `Card · Map · Canvas · Timeline · More` + "Explore Tools".
- Multiple documents can be open side by side (split panes).

### 1.3 Cards
- Title (large, serif/mono display), **type badge** top-right (changeable), visibility (eye) toggle.
- **Aliases** (chips, used for linking), **Properties** rows: text/number values or **card
  references** (chips with card icons), `+ Add Property`.
- **Cover image** (3:4 portrait or 16:9 landscape; crop/rotate/remove on hover).
- **Body = blocks**: text sections with headings (Overview, Early Life…), media, map, relation tree,
  timeline, tool blocks (5e stat block, character sheet…). Bottom block bar: `Text · Media · Map ·
  5e Stat Block · 5e Character Sheet …`.
- Mentions of other card names/aliases are auto-linked (underlined/highlighted).
- Entity Detection (suggests new cards for unknown proper nouns) + Guided Templates (restructure
  notes into template). Toggle in Preferences.

### 1.4 Types & templates (World settings → Types)
- Default types: Character, Ecology, Event, Faction, Item, Location, Lore (each with subtypes,
  e.g. Location → Kingdom, City).
- Per type: icon, **Properties** (default property set, sync to existing cards), **Template**
  (default blocks), **Settings** (image orientation, visibility on site). Create/rename/reorder/delete.

### 1.5 Maps
- Upload a background image (swap later without losing annotations).
- **Layers** (separate views of the same map).
- **Zones**: click vertices to draw polygon, close on first point; add/delete points; drag vertex
  onto another zone to merge borders (shift-drag to split); color, pattern, opacity, label font/
  size/color; link zone → card.
- **Pins**: right-click or drag a card from the sidebar onto map; size + icon; link to card.
- **Text labels**. Map can be embedded as a block in a card.

### 1.6 Canvas
- Infinite board: cards, images, text, sections, groups, free-draw pen. Mind maps / moodboards.

### 1.7 Relationship trees
- Nodes (linked to a card → shows name+image, or free-named). Add node via directional arrows on
  node edges or "Add node". Drag point-to-point to connect. Relationship type prompt (with custom
  types + icons). Line style solid/dashed/dotted. Movable
  attachment points. Free draw + text. Right-click → mark deceased/alive. **Variants** (alt
  versions of a tree). Tree links are NOT shown in the graph.

### 1.8 Timelines
- Calendars: Earth, Generic (12×30), Custom (hours/day, days/month, months/year, month names),
  save as preset. Linear years with custom suffixes, or cyclical **Eras** that reset.
- **Ages** (spans, bars below year line) and **Events** (points, above line); description, image,
  icon, color, link to cards. Scroll = pan, Ctrl/Cmd+scroll or buttons = zoom; granularity
  year → day → hour.

### 1.9 Graph ("the Web")
- Force graph of cards; edges from mentions and card-reference properties. Clusters labelled by
  type; hover highlights neighbours; drag & pin; type filters; settings at bottom-left.

### 1.10 Wiki & sharing
- Visibility: Private (default), Unlisted (link, optional password), Public (paid). Custom domain.
- Per-document share links (view; edit for subscribers).
- Hide content: spoiler mask, fully hidden text, hidden block, hidden document; per-type visibility.
  Collaborators see everything.
- Wiki customization: header/body fonts, colors, accent; layouts **Default** (banner, title,
  description, featured-cards carousel + editable card grid) and **Traditional** (old-school,
  sections per type, "Edit view" per section). Pages grouping: by type or manual.
- Reader: search, left sidebar by type/subtype, hyperlinks, clickable map pins.
- **Manual republish** required for changes to go live.

### 1.11 Manuscript (manuscripts)
- Stories with book covers (hardcover/paperback/paper; art or colour+texture), chapters with
  multiple **drafts**, chapter list with word counts, revision history, focus mode, split view
  with cards/maps/notes, notes (per chapter or general, created from highlighted text),
  auto-links + @mentions, audio per paragraph/chapter, per-chapter styling (font, dark/light,
  background, image/title position, reading mode), Write ↔ Publish modes, publish per chapter,
  reading-time stats, export EPUB / PDF / DOCX.

### 1.12 Tools
- **Explore** (categories: TTRPG, Game Dev, Writing…), **Library** (installed in world; removing a
  tool keeps its documents), **Extensions** (SDK for devs, reviewed submissions; API on Pro+).
- Tool page: name, badge (core/alpha), preview, likes, #worlds, version, creator, last updated,
  description, reviews (thumbs + comments).
- Dialogue tool: branching conversation, **Graph mode** (nodes = lines with numbered replies) and
  **Walk mode** (play the scene, number keys choose, back, Esc exits), card-linked speakers,
  per-line audio.
- Audio tool: soundscape library (scenes), soundboard, create soundscape, categories.
- Trade Routes: time-stepped simulation (season/month, play/pause/step).

### 1.13 World settings panel
World settings (name, description, genre tags, wiki link/publish) · Types · Media (gallery with type
tag filters, bundled art + uploads) · Collaboration (invite, roles) · Site & domain · Theme
(Explore community themes / Edit: background, grain, fonts, UI colours, dark/light, no-transparency
performance mode) · Import (beta: drop files → parsed & classified → review) · Export (writing only
MD+JSON, or full with media; per-document export) · Preferences (Entity Detection, Auto-linking) ·
Archive (restore / delete forever).

### 1.14 Plans
Free: 1 world, 20 docs, 100 MB · Hobbyist $5.75/mo: 2 worlds, unlimited docs, 1 GB, 3 Manuscript
stories, private share links · Pro $10.75/mo: unlimited worlds/media/stories, public + password
publishing, custom domain, 3 collaborators, API · Studio $29.17/mo: 5 collaborators, roles &
permissions, org-owned worlds, admin panel.

---

## 2. Throughline — what we build

Stack: **React Router v8 (framework mode, SSR)** · **PostgreSQL 17** (Docker, port 5433) via
**Drizzle ORM** · Tailwind v4 · TipTap v3 editor · Yjs + Hocuspocus for live collaboration ·
React Flow (canvas / trees / dialogue) · Leaflet + Geoman (maps) · force-graph (web).

Billing is simulated — plans are a DB field, no payments.

### 2.1 Design decisions worth calling out
1. **Unified graph** — relation-tree edges and typed property links can appear in the web
   (toggle), edges labelled by relationship.
2. **Persistent custom relationship types** (world-level, with icon + colour + inverse label).
3. **Backlinks panel** on every card ("Mentioned in", "Referenced by", "On maps", "In timelines").
4. **Richer version history**: automatic + named snapshots, a line diff against
   the current text, and restore that first snapshots the current state (restores are undoable).
5. **Private, on-device entity detection & auto-linking** — heuristic, no third-party AI calls.
6. **Nested maps** — a pin can open a child map (continent → city → building), breadcrumb nav.
7. **Wiki auto-publish** option (vs manual republish) + publish diff preview.
8. **Command palette (⌘K)** with actions (create, open, jump, toggle), not just search.
9. **Obsidian-compatible export/import** (Markdown with `[[wikilinks]]` + frontmatter) and full
   JSON round-trip, including maps/canvases/timelines/trees.
10. **Card ↔ timeline linkage** — events linked to a card show on that card; card dates can seed
    timeline events.
11. **Secrets per block for players** — GM-only blocks + "reveal to wiki" toggles, spoiler marks.
12. **Live presence** (avatars + carets) in every editor, not only text.
13. **Extensions v1** — sandboxed iframe tools with a tiny postMessage SDK (read/write the tool
    document, read cards).
14. **Every create action works or explains why** (no silent failures).
15. **Getting-started checklist** on Home for new worlds; **⌘\\** toggles the sidebar.
16. **Asset-free procedural art & audio**: map templates, covers, themes and radio stations are
    generated (SVG / CSS gradients / Web Audio) — no licensed media required.
