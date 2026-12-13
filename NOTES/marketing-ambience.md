# Marketing, favicon/manifest & Ambience — notes & requests for the lead

Owner files: `app/routes/marketing/landing.tsx`, `app/routes/marketing/pricing.tsx`, `app/features/marketing/**`,
`app/features/ambience/**`, `public/favicon.svg`, `public/manifest.webmanifest`. **No npm installs** (uses `radix-ui`
Accordion/Slider, `lucide-react` already present).

## Ambience contract (unchanged exports)
- `RadioButton` — self-contained (button + glass popover). No TopBar changes needed.
- `RadioChips` — pinned stations as "Play <station>" chips; optional `className` prop.
- `useRadio()` — `{ current, playing, play(id), stop(), toggle(id), volume, setVolume, mode, setMode, pins, isPinned,
  togglePin, stations }`. `STATIONS` = 24 station defs (`{ id, name, icon, tagline, group, hue, level, build }`).
- Extra exports: `RadioPanel`, `StationTile`, `Equalizer`.
- State (volume, FM/AM, pins) persists in `localStorage["lf:ambience"]`; default pins: Hearthfire Inn, Rain on the
  Library, Writers' Desk. The engine is a module singleton, so audio keeps playing across client navigations.
- SSR-safe: the AudioContext is created lazily on the first play click; suspended again 4 s after "No station".

## Requests (core files I don't own)
1. **`app/root.tsx` — manifest + theme colour.** Add to `links`: `{ rel: "manifest", href: "/manifest.webmanifest" }`
   and in `<head>`: `<meta name="theme-color" content="#07070b" />`. Needed for install prompts on workspace pages
   (the TopBar's Install App). Landing and pricing already add the manifest link via their own `links` export — once
   root has it, tell me and I'll drop mine to avoid a duplicate tag.
2. **`public/favicon.ico`** is the old default icon; browsers that probe `/favicon.ico` will still show it. Suggest
   deleting it (or I can replace it with a generated .ico if you'd like — needs a tiny build step, so I left it).
3. (Optional) **Apple touch icon**: iOS ignores SVG icons. A 180×180 PNG (`/apple-touch-icon.png`) + a root `link`
   would polish "Add to Home Screen". Not done (no raster tooling in the repo).
4. (Optional) **Home**: `RadioChips` renders nothing when the user has unpinned everything. If you'd rather show a
   hint there ("Pin stations from the ambience"), say so and I'll add a `showEmpty` prop.

## Known gaps
- Web Audio can't register with the OS media session (no `<audio>` element), so hardware media keys don't control it.
- Stations were level-matched by offline rendering (RMS), not by ear in every browser; Safari may render reverb
  tails slightly differently.
- `/signup?plan=<id>` is passed from pricing CTAs; signup can ignore it (no plan pre-selection exists yet).
- Footer Terms/Privacy are labelled placeholders ("soon"), not links.
