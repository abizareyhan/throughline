// Real screenshots of the running app, captured by scripts/marketing-shots.mjs from the seeded
// sample worlds. Regenerate with:  node scripts/marketing-shots.mjs [name…]
//
// Captured at 1440×900 @2× and written out at 1280 wide, so the intrinsic size below is the real
// pixel size of the file and the browser can reserve the box before it loads.
import { cn } from "~/components/ui/cn";

const W = 1280;
const H = 800;

export interface Shot {
  src: string;
  alt: string;
}

/** Extension slug → the shot that shows it. Anything missing falls back to its glyph. */
export const TOOL_SHOTS: Record<string, Shot> = {
  maps: { src: "map", alt: "A city map with pins, zones and labels, each one linked to a card" },
  canvas: { src: "canvas", alt: "An infinite board of cards, notes and sketches" },
  timelines: { src: "timeline", alt: "A timeline of events across named eras" },
  "relation-trees": { src: "tree", alt: "A family tree of characters with named, styled links" },
  "world-graph": { src: "graph", alt: "A force-directed graph of every connection in a world" },
  "trade-routes": { src: "trade-routes", alt: "Markets and trade routes with prices moving by season" },
  notes: { src: "notes", alt: "A loose note page beside the rest of a world" },
  chat: { src: "chat", alt: "A group chat scene rendered as a phone, with a styling panel" },
  conversation: { src: "conversation", alt: "A script-style dialogue editor with speakers picked from cards" },
  dictionary: { src: "dictionary", alt: "A constructed-language lexicon with pronunciation and senses" },
  dialogue: { src: "dialogue", alt: "A branching dialogue graph of an interview" },
  "progress-clocks": { src: "clocks", alt: "Segmented progress clocks tracking threats" },
  table: { src: "table", alt: "A sortable table of typed columns" },
  soundscapes: { src: "soundscape", alt: "Layered ambience mixed into scenes" },
  embed: { src: "embed", alt: "An audio recording embedded beside the notes about it" },
};

export const SHOTS = {
  home: { src: "home", alt: "A world's home screen: recent work, stories and the structure graph" },
  card: { src: "card", alt: "A character card with typed properties, linked cards and templated sections" },
  palette: { src: "palette", alt: "The command palette open over a world, searching every document" },
  tools: { src: "tools", alt: "The extensions manager inside a world" },
  worlds: { src: "worlds", alt: "The list of worlds on one account" },
  mapReal: { src: "map-real", alt: "A real-world map with a historical city plotted on it" },
  wikiPublic: { src: "wiki-public", alt: "A published wiki as a reader sees it" },
  manuscript: { src: "manuscript", alt: "The Manuscript editor with chapters beside the world" },
  storyflow: { src: "storyflow", alt: "The interactive story editor: scenes, choices and variables" },
  play: { src: "play-scene", alt: "An interactive story being played, asking the reader for their name" },
} satisfies Record<string, Shot>;

/**
 * `data-privacy-ignore` on purpose: privacy mode is for a reader's own world, and masking the
 * marketing page's own screenshots would only hide the product from them.
 */
export function ShotImage({ shot, className, priority = false }: { shot: Shot; className?: string; priority?: boolean }) {
  return (
    <img
      src={`/marketing/${shot.src}.webp`}
      alt={shot.alt}
      width={W}
      height={H}
      loading={priority ? "eager" : "lazy"}
      decoding={priority ? "sync" : "async"}
      data-privacy-ignore
      className={cn("block w-full", className)}
    />
  );
}

/** A screenshot, framed only by a hairline. No fake window chrome — it is not a window. */
export function ShotFrame({ shot, className, priority }: { shot: Shot; label?: string; className?: string; priority?: boolean }) {
  return (
    <div className={cn("overflow-hidden rounded-lg border border-line bg-surface", className)}>
      <ShotImage shot={shot} priority={priority} />
    </div>
  );
}

/**
 * The real page, running, in an iframe — not a picture of it. Reserved for the public routes that
 * work without an account; everything else in the app needs one, so it is shown as a capture.
 */
export function LiveEmbed({ src, title, className, height = 560 }: { src: string; title: string; className?: string; height?: number }) {
  return (
    <div className={cn("overflow-hidden rounded-lg border border-line bg-surface", className)}>
      <iframe
        src={src}
        title={title}
        loading="lazy"
        style={{ height }}
        className="block w-full border-0"
        sandbox="allow-scripts allow-same-origin allow-forms"
      />
    </div>
  );
}
