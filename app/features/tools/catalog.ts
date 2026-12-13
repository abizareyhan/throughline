// Isomorphic tool catalog metadata (owned by the tools feature).
// Built-in core tools live in app/lib/defaults.ts (DEFAULT_TOOLS, lead-owned); the extra original
// tools below are upserted by catalog.server.ts.
import type { DocKind } from "~/db/schema";

export const TOOL_CATEGORIES = ["TTRPG", "Game Dev", "Writing", "Screenwriting", "Comics", "Animation", "Worldbuilding", "Audio"] as const;
export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export interface ExtraTool {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  badge: "core" | "alpha" | "beta" | null;
  icon: string;
  version: string;
  docKind: DocKind | null;
  providesBlock?: boolean;
}

export const EXTRA_TOOLS: ExtraTool[] = [
  {
    slug: "conversation",
    name: "Conversation",
    tagline: "Write dialogue as fast as you talk",
    description:
      "A script-style editor for quick back-and-forth scenes. Pick a speaker from your cards (or type any name), write the line and press Enter for the next one. Every conversation is also a Dialogue graph, so you can branch it whenever you like.",
    category: "Writing",
    badge: "beta",
    icon: "message-circle-more",
    version: "0.1.0",
    docKind: "dialogue",
  },
  {
    slug: "table",
    name: "Table",
    tagline: "Sortable tables for anything with rows",
    description:
      "Typed columns (text, number, checkbox, select, card link), sorting, filtering and CSV import/export. Keep price lists, rosters and loot tables tidy — and roll a random row when the dice call for it.",
    category: "Utilities",
    badge: null,
    icon: "table",
    version: "0.2.0",
    docKind: "tool",
  },
  {
    slug: "embed",
    name: "Embed",
    tagline: "Videos, audio and PDFs inside your world",
    description:
      "Paste a link to a video (YouTube or Vimeo), an audio file, a PDF or an image — or pick one from your media — and keep it right next to your notes.",
    category: "Utilities",
    badge: null,
    icon: "square-play",
    version: "0.1.0",
    docKind: "tool",
  },
  {
    slug: "dictionary",
    name: "Dictionary",
    tagline: "The lexicon of a constructed language",
    description:
      "Collect words with pronunciation, part of speech, numbered senses, example sentences and derivations. Define a letter map to transliterate into your own script, and browse the lexicon alphabetically or by root.",
    category: "Writing",
    badge: "beta",
    icon: "languages",
    version: "0.2.0",
    docKind: "tool",
  },
];

/** Extra category chips per tool (in addition to its DB category). */
const TOOL_TAGS: Record<string, ToolCategory[]> = {
  maps: ["Worldbuilding", "TTRPG", "Game Dev"],
  canvas: ["Worldbuilding", "Writing", "Comics", "Animation"],
  timelines: ["Worldbuilding", "Writing"],
  "relation-trees": ["Worldbuilding", "Writing"],
  "world-graph": ["Worldbuilding"],
  notes: ["Writing", "Screenwriting"],
  dialogue: ["Game Dev", "Writing", "Screenwriting"],
  conversation: ["Writing", "Screenwriting", "Comics", "Animation"],
  chat: ["Writing", "Screenwriting", "Comics", "Worldbuilding"],
  soundscapes: ["Audio", "TTRPG"],
  "trade-routes": ["TTRPG", "Worldbuilding", "Game Dev"],
  "radar-chart": ["TTRPG", "Game Dev", "Writing"],
  table: ["TTRPG", "Game Dev", "Worldbuilding"],
  embed: ["Animation", "Audio", "Comics"],
  dictionary: ["Worldbuilding", "Writing"],
};

export function categoriesOf(tool: { slug: string; category: string }): ToolCategory[] {
  const base = tool.category === "Game Development" ? "Game Dev" : tool.category;
  const set = new Set<ToolCategory>(TOOL_TAGS[tool.slug] ?? []);
  if ((TOOL_CATEGORIES as readonly string[]).includes(base)) set.add(base as ToolCategory);
  return [...set];
}

export const CURATED_SECTIONS: Array<{ key: string; title: string; blurb: string; slugs: string[]; community?: boolean }> = [
  { key: "story", title: "Story Planning", blurb: "Plot, pace and voice", slugs: ["chat", "timelines", "conversation", "dialogue", "notes", "canvas"] },
  { key: "world", title: "Worldbuilding", blurb: "Places, powers and the ties between them", slugs: ["world-graph", "maps", "relation-trees", "trade-routes", "canvas"] },
  { key: "characters", title: "Characters", blurb: "Traits, ties and voices", slugs: ["radar-chart", "relation-trees", "dialogue"] },
  { key: "reference", title: "Reference & Data", blurb: "Facts you look up mid-session", slugs: ["table", "dictionary", "embed", "notes"] },
  { key: "media", title: "Media & Sound", blurb: "Video, audio and ambience", slugs: ["embed", "soundscapes"] },
  { key: "community", title: "From the community", blurb: "Made with the Extensions", slugs: ["dictionary"], community: true },
];

export const NEW_SLUGS = ["chat", "conversation", "dictionary", "table", "embed"];

/** Tools retired from Throughline. Their catalog rows are pruned; documents made with them are kept but no longer open. */
export const REMOVED_TOOL_SLUGS = [
  "5e-character-sheet",
  "5e-stat-block",
  "dice-pool-sheet",
  "percentile-sheet",
  "narrative-sheet",
  "moves-sheet",
  "model-viewer",
  "homebrew-codex",
] as const;

export const builtinToolId = (slug: string) => `tool_${slug}`;
export const slugFromBuiltinId = (id: string | null | undefined) => (id && id.startsWith("tool_") ? id.slice(5) : null);

/** Tools rendered by a React view inside SandboxToolEditor (doc kind "tool", runtime builtin). */
export const BUILTIN_TOOL_VIEWS = ["table", "embed", "dictionary", "radar-chart"] as const;

export const DOC_TITLE_BY_SLUG: Record<string, string> = {
  chat: "New chat",
  conversation: "Untitled conversation",
  table: "Untitled table",
  embed: "Untitled embed",
  dictionary: "Untitled lexicon",
  "radar-chart": "Untitled radar comparison",
};

/** Catalog row returned by loaders and /api/worlds/:worldId/tools. */
export interface CatalogTool {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  categories: ToolCategory[];
  badge: "core" | "alpha" | "beta" | null;
  icon: string;
  version: string;
  runtime: "builtin" | "sandbox";
  docKind: string | null;
  providesBlock: boolean;
  defaultInstalled: boolean;
  status: "draft" | "review" | "published" | "rejected";
  creatorId: string | null;
  creatorName: string | null;
  updatedAt: string;
  installed: boolean;
  isNew: boolean;
}



export function formatCount(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}m`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

export const STARTER_TOOL_CODE = `<!-- A extension is one HTML file. The Throughline SDK is available as window.tl -->
<style>
  body { font: 14px/1.5 system-ui, sans-serif; color: #e8e6f0; margin: 16px; }
  h2 { font-size: 15px; margin: 0 0 12px; letter-spacing: .02em; }
  li { display: flex; gap: 8px; align-items: center; padding: 6px 0; border-bottom: 1px solid #ffffff14; }
  li.done span { text-decoration: line-through; opacity: .5; }
  small { color: #a8a3b8; }
  input, select, button { font: inherit; color: inherit; background: #ffffff10; border: 1px solid #ffffff20; border-radius: 8px; padding: 5px 8px; }
  button { cursor: pointer; }
  form { display: flex; gap: 6px; margin-top: 12px; }
  input[type=text] { flex: 1; }
</style>

<h2>Quest board</h2>
<ul id="list" style="list-style:none;padding:0;margin:0"></ul>
<form id="add">
  <input id="title" type="text" placeholder="New quest…" />
  <select id="giver"><option value="">No quest giver</option></select>
  <button>Add</button>
</form>

<script>
  let quests = [];
  let cards = [];

  function render() {
    const list = document.getElementById("list");
    list.innerHTML = "";
    quests.forEach((q, i) => {
      const li = document.createElement("li");
      li.className = q.done ? "done" : "";
      const giver = cards.find((c) => c.id === q.giverId);
      li.innerHTML = '<input type="checkbox"' + (q.done ? " checked" : "") + (lf.readOnly ? " disabled" : "") + '> <span></span> <small></small>';
      li.querySelector("span").textContent = q.title;
      li.querySelector("small").textContent = giver ? "from " + giver.title : "";
      li.querySelector("input").onchange = () => {
        quests[i] = { ...q, done: !q.done };
        lf.setData({ quests });
      };
      list.appendChild(li);
    });
  }

  lf.ready(async ({ data, readOnly }) => {
    quests = data.quests || [];
    cards = await lf.listCards();
    const select = document.getElementById("giver");
    cards.forEach((c) => select.add(new Option(c.title, c.id)));
    if (readOnly) document.getElementById("add").style.display = "none";
    render();
  });

  // Someone else edited the document — re-render.
  lf.onData((data) => { quests = data.quests || []; render(); });

  document.getElementById("add").onsubmit = (e) => {
    e.preventDefault();
    const title = document.getElementById("title").value.trim();
    if (!title) return;
    quests.push({ title, giverId: document.getElementById("giver").value || null, done: false });
    document.getElementById("title").value = "";
    lf.setData({ quests });
    render();
  };
</script>
`;
