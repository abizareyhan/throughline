/**
 * Sample-world builder: a small DSL over the real server functions, so every sample world is created
 * exactly like a user would create it (kit → types, relationships, tools, vocabulary) and then filled in.
 *
 *   const w = await SampleWorld.create({ userId, kit: "school", name: "Maplewood High", ... });
 *   await w.cards([...]);           // cards first (so everything else can reference them by key)
 *   await w.imageMap({ ... });      // maps, timelines, trees, canvases, notes, dialogues, stories…
 *   await w.finish({ wiki: { ... } });
 *
 * Temporal mode (app/lib/epochs.ts): `await w.periods({ granularity: "month", periods: [{ key: "t1", name: "First term",
 * start: [2025, 4] }, …] })` before the trees; tree edges then take `since` / `until` (period keys) and
 * `await w.propsOverTime("hana", { "Relationship status": { t1: "Crushing", fest: "Dating" } })` sets values per period.
 *
 * Text uses a tiny markup: blank line = new paragraph, "## " heading, "- " bullets, "> " quote,
 * "!secret " GM secret block, [[key]] or [[key|label]] mention, **bold**, *italic*, ||spoiler||.
 *
 * ── Translations (content languages; see app/i18n/content.ts + NOTES/i18n.md) ──────────────────
 * The sample text itself is the DEFAULT language. Enable more languages, then add `i18n` per language:
 *
 *   await w.languages(["id"]);                       // default "en" + Bahasa Indonesia (2nd arg = default)
 *   await w.vocabulary("id", { card: { one: "Entri", many: "Entri" } });   // optional UI words per language
 *   await w.cards([{ key: "mara", title: "Mara Vell", props: { Role: "Captain", Status: "Alive" },
 *     blocks: [{ title: "Overview", text: "..." }, { title: "Gallery", media: { caption: "At the helm" } }],
 *     i18n: { id: {
 *       title: "Mara Vell", aliases: ["Sang Kapten"],
 *       blocks: { Overview: "Teks dalam **Bahasa Indonesia**, boleh [[key]] (judul terjemahan dipakai)…",
 *                 Gallery: { title: "Galeri", caption: "Di kemudi" } },           // keyed by DEFAULT block title
 *       props: { Role: "Kapten",                                                  // text/date/tags value
 *                Status: { name: "Status", options: { Alive: "Hidup", Dead: "Wafat" } } },  // select labels
 *     } } }]);
 *   await w.note("n1", "Harbour log", "…", { i18n: { id: { title: "Catatan pelabuhan", text: "…" } } });
 *   await w.imageMap({ …, i18n: { id: { title: "Peta" } },
 *     pins: [{ at, label: "Old Mill", i18n: { id: "Kincir Tua" } }],       // zones/paths: label, labels: text
 *     labels: [{ at, text: "The Reach", i18n: { id: "Tanah Jangkauan" } }] });
 *   await w.timeline({ …, i18n: { id: { title: "Linimasa" } },
 *     items: [{ title: "The Flood", start, i18n: { id: { title: "Banjir Besar", description: "…" } } }] });
 *   await w.story({ …, i18n: { id: { title: "Payung Pinjaman", subtitle: "…" } },          // → stories.i18n
 *     chapters: [{ title, text, i18n: { id: { title: "Hujan di Hari Pertama", text: "… [[hana]] …" } } }],
 *     notes: [{ title, text, i18n: { id: { title, text } } }] });
 *     // chapter title → chapters.i18n; text → the draft's `body@id` (published with the chapter, /read?lang=id)
 *   w.interactiveStory({ …, i18n: { id: { title, subtitle, chapters: ["Pekan Pindahan", "Hari Festival"] } },
 *     variables: [{ key: "courage", name: "Courage", i18n: { id: { name: "Keberanian", description, group } } }],
 *     scenes: [{ key, title, text, ending, i18n: { id: { title, text: "… {{Keberanian}} …\n\n!if courage >= 3: …", endingTitle } } }],
 *     choices: [{ from, label, lockedHint, input, i18n: { id: { label, lockedHint, placeholder } } }] });
 *     // scene text → `scene:<id>@id` (same markup, "!if" conditions name variables by key or any language's name);
 *     // titles/labels/names → the items' `i18n` maps; publishFlow puts them in published_flow.i18n (/play?lang=id).
 *
 * Anything without a translation falls back to the default language (editor, sidebar, wiki).
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import * as Y from "yjs";
import { PlanBuilder, type IndoorPlanData } from "~/features/map/indoor/builder";
import { INDOOR_TEMPLATES } from "~/features/map/indoor/templates";
import { MAP_TEMPLATES, templateSvg } from "~/features/map/templates";
import type { PlanTheme } from "~/features/map/types";
import { presetRecipe, type StyleRecipe } from "~/features/map/world/style";
import { COLOR_PRESETS } from "~/features/wiki/theme";
import { createChapter, createNote, createStory, ensurePublicSlug, publishChapter } from "~/features/manuscript/manuscript.server";
import { buildFlowYDoc, publishFlow } from "~/features/story/flow.server";
import type { CheckFormula, ChoiceKind, ConditionGroup, Effect, EndingKind, FlowSettings, Op, StoryChoice, StoryScene, StoryVariable, Value, VarKind } from "~/features/story/types";
import { db, schema } from "~/lib/db.server";
import type { BlockTranslation, DocI18n, DocTranslation } from "~/i18n/content";
import { tiptapToText } from "~/lib/derive";
import { EPOCH_COLORS } from "~/lib/epochs";
import type { TermOverrides } from "~/lib/terms";
import { newId, slugify } from "~/lib/ids";
import { recomputeLinks } from "~/lib/links.server";
import { saveBuffer } from "~/lib/media.server";
import { storage, storageKey } from "~/lib/storage.server";
import { publishDocument, publishWorld } from "~/lib/publish.server";
import { THEME_PRESETS } from "~/lib/themes";
import type { PropertyEntry, ThemeConfig, WikiSettings } from "~/lib/types";
import { createDocument, createWorld } from "~/lib/world.server";
import { noteFallback, sampleAvatar, samplePhoto, takeImageryStats, type SampleImage } from "./imagery";
import { KIT_IMAGERY, type KitImagery } from "./imagery-queries";

export type Node = Record<string, unknown>;
type DocKind = Parameters<typeof createDocument>[0]["kind"];
type TypeRow = typeof schema.cardTypes.$inferSelect;

// ─── Rich text ──────────────────────────────────────────────────────────────

const INLINE = /(\[\[[^\]]+\]\]|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\|\|[^|]+\|\|)/g;

export function inline(text: string, resolve: (key: string) => { id: string; title: string }): Node[] {
  const out: Node[] = [];
  for (const part of text.split(INLINE)) {
    if (!part) continue;
    if (part.startsWith("[[")) {
      const [key, label] = part.slice(2, -2).split("|");
      const r = resolve(key.trim());
      let text = (label ?? r.title).trim();
      // "the [[rooftop]]" with a card titled "The Rooftop" → "the Rooftop", not "the The Rooftop".
      const prev = out[out.length - 1];
      if (!label && /^the\s/i.test(text) && prev?.type === "text" && !prev.marks && /\bthe\s+$/i.test(String(prev.text))) text = text.slice(4);
      out.push({ type: "mention", attrs: { id: r.id, label: text } });
    } else if (part.startsWith("**")) out.push({ type: "text", text: part.slice(2, -2), marks: [{ type: "bold" }] });
    else if (part.startsWith("||")) out.push({ type: "text", text: part.slice(2, -2), marks: [{ type: "spoiler" }] });
    else if (part.startsWith("*") && part.endsWith("*") && part.length > 2) out.push({ type: "text", text: part.slice(1, -1), marks: [{ type: "italic" }] });
    else out.push({ type: "text", text: part });
  }
  return out;
}

export function rich(md: string, resolve: (key: string) => { id: string; title: string }): Node {
  const content: Node[] = [];
  const para = (s: string): Node => {
    const c = inline(s.replace(/\s*\n\s*/g, " ").trim(), resolve);
    return c.length ? { type: "paragraph", content: c } : { type: "paragraph" };
  };
  for (const chunk of md.trim().split(/\n\s*\n/)) {
    const s = chunk.trim();
    if (!s) continue;
    if (s === "---") content.push({ type: "horizontalRule" });
    else if (s.startsWith("### ")) content.push({ type: "heading", attrs: { level: 3 }, content: inline(s.slice(4), resolve) });
    else if (s.startsWith("## ")) content.push({ type: "heading", attrs: { level: 2 }, content: inline(s.slice(3), resolve) });
    else if (s.startsWith("!secret ")) content.push({ type: "secretBlock", content: [para(s.slice(8))] });
    else if (s.startsWith("> ")) content.push({ type: "blockquote", content: [para(s.replace(/^>\s?/gm, ""))] });
    else if (/^- /.test(s))
      content.push({
        type: "bulletList",
        content: s.split(/\n(?=- )/).map((li) => ({ type: "listItem", content: [para(li.replace(/^- /, ""))] })),
      });
    else content.push(para(s));
  }
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

// ─── Procedural art (original SVG) ──────────────────────────────────────────

export interface Palette {
  /** Base hue offset added to the per-name hue. */
  hue?: number;
  sat?: number;
  light?: number;
  dark?: number;
  /** Decoration style for covers. */
  motif?: "rings" | "grid" | "waves" | "stars" | "petals" | "bars";
  font?: string;
}

function hueOf(s: string) {
  return [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
}

export function coverSvg(name: string, glyph: string, pal: Palette, landscape = false) {
  const h = (hueOf(name) + (pal.hue ?? 0)) % 360;
  const s = pal.sat ?? 55;
  const [w, hgt] = landscape ? [800, 450] : [600, 800];
  const cx = w / 2;
  const cy = hgt * 0.44;
  const stroke = `hsl(${h} 70% 85%)`;
  const motif = (() => {
    switch (pal.motif ?? "rings") {
      case "grid":
        return Array.from({ length: 16 }, (_, i) => `<path d="M${(i * w) / 15} 0V${hgt}M0 ${(i * hgt) / 15}H${w}"/>`).join("");
      case "waves":
        return Array.from({ length: 12 }, (_, i) => `<path d="M0 ${40 + i * (hgt / 11)} q${w / 8} -30 ${w / 4} 0 t${w / 4} 0 t${w / 4} 0 t${w / 4} 0"/>`).join("");
      case "stars":
        return Array.from({ length: 70 }, (_, i) => `<circle cx="${(i * 97) % w}" cy="${(i * 53) % hgt}" r="${(i % 3) + 0.6}" fill="${stroke}"/>`).join("");
      case "petals":
        return Array.from({ length: 12 }, (_, i) => `<ellipse cx="${cx}" cy="${cy}" rx="${hgt * 0.36}" ry="${hgt * 0.1}" transform="rotate(${i * 15} ${cx} ${cy})"/>`).join("");
      case "bars":
        return Array.from({ length: 10 }, (_, i) => `<rect x="${i * (w / 10) + 8}" y="${hgt * (0.55 + ((i * 37) % 30) / 100)}" width="${w / 10 - 16}" height="${hgt}" />`).join("");
      default:
        return Array.from({ length: 7 }, (_, i) => `<circle cx="${cx}" cy="${cy}" r="${60 + i * 38}"/>`).join("");
    }
  })();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${hgt}" viewBox="0 0 ${w} ${hgt}">
  <defs>
    <radialGradient id="g" cx="50%" cy="35%" r="80%"><stop offset="0" stop-color="hsl(${h} ${s}% ${pal.light ?? 58}%)"/><stop offset="1" stop-color="hsl(${(h + 40) % 360} ${Math.max(20, s - 10)}% ${pal.dark ?? 13}%)"/></radialGradient>
    <filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .1 0"/></filter>
  </defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <g opacity=".22" stroke="${stroke}" fill="none" stroke-width="1.5">${motif}</g>
  <text x="50%" y="47%" text-anchor="middle" dominant-baseline="middle" font-family="${pal.font ?? "Georgia, serif"}" font-size="${landscape ? 150 : 220}" fill="hsl(${h} 60% 93%)" opacity=".93">${glyph}</text>
  <rect width="100%" height="100%" filter="url(#n)"/>
</svg>`;
}

export function bannerSvg(title: string, pal: Palette) {
  const h = (hueOf(title) + (pal.hue ?? 0)) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="500" viewBox="0 0 1600 500">
  <defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h} ${pal.sat ?? 50}% ${pal.light ?? 40}%)"/><stop offset="1" stop-color="hsl(${(h + 60) % 360} 45% ${pal.dark ?? 12}%)"/></linearGradient></defs>
  <rect width="1600" height="500" fill="url(#b)"/>
  <g fill="none" stroke="hsl(${h} 70% 85%)" opacity=".18">${Array.from({ length: 14 }, (_, i) => `<circle cx="${1200 + (i % 3) * 40}" cy="250" r="${40 + i * 30}"/>`).join("")}</g>
</svg>`;
}

// ─── Builder ────────────────────────────────────────────────────────────────

type PropValue = string | number | boolean | null | string[];

/** Per content language ("id" → …). */
export type LangMap<T> = Partial<Record<string, T>>;

/** A card's translation into one language (see the header comment). */
export interface CardI18nSpec {
  title?: string;
  aliases?: string[];
  /** Keyed by the block's DEFAULT-language title: markdown for text blocks, or { title?, text?, caption? }. */
  blocks?: Record<string, string | { title?: string; text?: string; caption?: string }>;
  /** Keyed by property NAME: a text/date/tags value, or { name?, value?, options?: { canonical: label } }. */
  props?: Record<string, PropValue | { name?: string; value?: PropValue; options?: Record<string, string> }>;
}

export interface CardSpec {
  key: string;
  title: string;
  /** Translations per content language (enable languages with `w.languages([...])`). */
  i18n?: LangMap<CardI18nSpec>;
  /** Type or subtype name, as named in the kit (e.g. "Character", "Main cast", "Clue"). */
  type?: string;
  aliases?: string[];
  /** Property values by name. Card references use "@key" (single) or ["@a", "@b"]. */
  props?: Record<string, PropValue>;
  blocks?: BlockSpec[];
  /**
   * Covers are real imagery: people-like types (Character, Person, NPC, Crew…) get a DiceBear avatar, everything
   * else an openly licensed photo (query from imagery-queries.ts, or type + genre). false = no cover; a string is
   * the glyph of the generated fallback art (used only when no photo can be fetched).
   */
  cover?: string | false;
  /** Photo search for the cover ("commons: …", "… #2" — see scripts/samples/imagery.ts). */
  photo?: string;
  /** Avatar cover (style defaults to the world's avatar style, seed to the title). */
  avatar?: { style?: string; seed?: string };
  icon?: string;
  hidden?: boolean;
  /** Nest under another card. */
  parent?: string;
  folder?: string;
}

/** A block's translation: markdown for text blocks, or { title?, text?, caption? }. */
export type BlockI18nSpec = string | { title?: string; text?: string; caption?: string };

export type BlockSpec = (
  | { title: string; text: string; hidden?: boolean; hideTitle?: boolean; collapsed?: boolean }
  | { title: string; embed: string; hideTitle?: boolean }
  | { title: string; tool: string; data: Record<string, unknown> }
  | { title: string; media: { svg?: string; url?: string; caption?: string; photo?: string } }
) & {
  /** Per-language translation of this block (also works for blocks added later with appendBlocks). */
  i18n?: LangMap<BlockI18nSpec>;
};

export interface PinSpec {
  at: [number, number];
  label: string;
  /** Translated label per language. */
  i18n?: LangMap<string>;
  card?: string;
  icon?: string;
  color?: string;
  size?: "sm" | "md" | "lg";
  layer?: string;
  childMap?: string;
}

interface Ctx {
  worldId: string;
  userId: string;
  palette: Palette;
  kit?: string;
}

export class SampleWorld {
  readonly worldId: string;
  readonly userId: string;
  readonly palette: Palette;
  /** Photo queries + avatar style for this kit (scripts/samples/imagery-queries.ts). */
  private imagery: KitImagery | undefined;
  /** Photos already used in this world (no repeats). */
  private usedPhotos = new Set<string>();
  private usedImageryKeys = new Set<string>();
  private keys = new Map<string, { id: string; title: string; kind: string }>();
  private deferred: Array<() => Promise<void>> = [];
  private types: Array<typeof schema.cardTypes.$inferSelect> = [];
  private rels: Array<typeof schema.relationshipTypes.$inferSelect> = [];
  private folders = new Map<string, string>();
  /** Translated card titles (key → lang → title), so translated text mentions use them. */
  private trTitles = new Map<string, Record<string, string>>();

  private constructor(ctx: Ctx) {
    this.worldId = ctx.worldId;
    this.userId = ctx.userId;
    this.palette = ctx.palette;
    this.imagery = ctx.kit ? KIT_IMAGERY[ctx.kit] : undefined;
  }

  static async create(opts: {
    userId: string;
    kit: string;
    name: string;
    description: string;
    genres?: string[];
    palette?: Palette;
    theme?: string | Partial<ThemeConfig>;
    iconGlyph?: string;
  }) {
    const worldId = await createWorld({ userId: opts.userId, name: sampleWorldName(opts.kit, opts.name), kit: opts.kit, genres: opts.genres, description: opts.description });
    const w = new SampleWorld({ worldId, userId: opts.userId, palette: opts.palette ?? {}, kit: opts.kit });
    await w.reload();
    if (opts.theme) await w.theme(opts.theme);
    const iconImg = w.imagery ? await samplePhoto(w.imagery.icon, { variant: "icon", used: w.usedPhotos }) : null;
    if (w.imagery && !iconImg) noteFallback("world icon");
    const icon = iconImg
      ? await w.saveImage("world-icon", iconImg, ["icon"])
      : await w.saveSvg("world-icon", coverSvg(opts.name, opts.iconGlyph ?? opts.name[0], { ...w.palette, motif: "rings" }), ["icon"]);
    await db.update(schema.worlds).set({ iconUrl: icon }).where(eq(schema.worlds.id, worldId));
    return w;
  }

  private async reload() {
    this.types = await db.select().from(schema.cardTypes).where(eq(schema.cardTypes.worldId, this.worldId));
    this.rels = await db.select().from(schema.relationshipTypes).where(eq(schema.relationshipTypes.worldId, this.worldId));
  }

  private get base() {
    return { worldId: this.worldId, userId: this.userId, plan: "self-hosted" };
  }

  // ── lookup ──
  id(key: string) {
    const hit = this.keys.get(key);
    if (!hit) throw new Error(`[samples] unknown key "${key}"`);
    return hit.id;
  }
  resolve = (key: string) => {
    const hit = this.keys.get(key);
    if (!hit) throw new Error(`[samples] unknown key "${key}" in text`);
    return { id: hit.id, title: hit.title };
  };
  has(key: string) {
    return this.keys.has(key);
  }
  text(md: string) {
    return rich(md, this.resolve);
  }
  /** Rich text in a translation language: [[key]] mentions use the target's translated title. */
  textIn(md: string, lang: string) {
    return rich(md, (key) => {
      const hit = this.resolve(key);
      return { id: hit.id, title: this.trTitles.get(key)?.[lang] ?? hit.title };
    });
  }

  // ── languages ──
  /** Content languages: the sample text is `defaultLang`; `enabled` are its translations. */
  async languages(enabled: string[], defaultLang = "en") {
    const w = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, this.worldId), columns: { preferences: true } });
    const languages = { default: defaultLang, enabled: [defaultLang, ...enabled.filter((l) => l !== defaultLang)] };
    await db.update(schema.worlds).set({ preferences: { ...w!.preferences, languages } }).where(eq(schema.worlds.id, this.worldId));
  }
  /** World vocabulary for another UI language (e.g. "id": { card: { one: "Entri", many: "Entri" } }). */
  async vocabulary(locale: string, terms: TermOverrides) {
    const w = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, this.worldId), columns: { preferences: true } });
    const prefs = w!.preferences;
    const next = locale === "en" ? { ...prefs, terms } : { ...prefs, termsI18n: { ...(prefs.termsI18n ?? {}), [locale]: terms } };
    await db.update(schema.worlds).set({ preferences: next }).where(eq(schema.worlds.id, this.worldId));
  }
  /** Merge translations into documents.i18n (seeded into the Y.Doc's `@lang` fields on first open). */
  private async mergeI18n(docId: string, add: DocI18n) {
    const row = await db.query.documents.findFirst({ where: eq(schema.documents.id, docId), columns: { i18n: true } });
    const out: DocI18n = { ...(row?.i18n ?? {}) };
    for (const [lang, tr] of Object.entries(add)) {
      if (!tr) continue;
      const merged: DocTranslation = { ...(out[lang] ?? {}), ...tr };
      const text = [merged.title, ...(merged.aliases ?? []), ...Object.values(merged.blocks ?? {}).flatMap((b) => [b.title, b.caption, b.doc ? tiptapToText(b.doc) : ""]), merged.body ? tiptapToText(merged.body) : ""];
      for (const p of Object.values(merged.props ?? {})) text.push(Array.isArray(p.value) ? p.value.join(" ") : typeof p.value === "string" ? p.value : "", ...Object.values(p.options ?? {}));
      merged.contentText = text.filter(Boolean).join("\n").trim();
      out[lang] = merged;
    }
    await db.update(schema.documents).set({ i18n: out }).where(eq(schema.documents.id, docId));
  }
  /** Document title translations ({ id: { title } }) for maps, timelines, trees… */
  private async titleI18n(docId: string, i18n?: LangMap<{ title?: string }>) {
    if (!i18n) return;
    await this.mergeI18n(docId, Object.fromEntries(Object.entries(i18n).flatMap(([l, v]) => (v?.title ? [[l, { title: v.title }]] : []))));
  }
  /** Per-language metadata for stories.i18n / chapters.i18n: only non-empty strings of `fields`. */
  private metaI18n(i18n: LangMap<Record<string, unknown>> | undefined, fields: string[]) {
    const out: Record<string, Record<string, string>> = {};
    for (const [l, v] of Object.entries(i18n ?? {})) {
      const x = Object.fromEntries(fields.flatMap((f) => (typeof v?.[f] === "string" && (v[f] as string).trim() ? [[f, v[f] as string]] : [])));
      if (Object.keys(x).length) out[l] = x;
    }
    return out;
  }
  /** `{ id: "Kincir Tua" }` → element `i18n` map `{ id: { label: "Kincir Tua" } }`. */
  private elementI18n(i18n: LangMap<string> | undefined, field: "label" | "text" | "title" | "name" | "line") {
    return i18n ? { i18n: Object.fromEntries(Object.entries(i18n).flatMap(([l, v]) => (v ? [[l, { [field]: v }]] : []))) } : {};
  }
  /** Element `i18n` from an object spec `{ id: { text, title } }` (only string fields). */
  private elementI18nObj(i18n: LangMap<Record<string, unknown>> | undefined) {
    if (!i18n) return {};
    const out = Object.fromEntries(
      Object.entries(i18n).flatMap(([l, v]) => {
        const fields = Object.fromEntries(Object.entries(v ?? {}).filter(([, x]) => typeof x === "string" && x));
        return Object.keys(fields).length ? [[l, fields]] : [];
      }),
    );
    return Object.keys(out).length ? { i18n: out } : {};
  }
  /** Translate a named thing (layer, lane, variant, floor…) from spec `{ id: { [defaultName]: translated } }`. */
  private namedI18n(name: string, maps: LangMap<Record<string, string> | undefined> | undefined, field = "name") {
    const out: Record<string, Record<string, string>> = {};
    for (const [l, m] of Object.entries(maps ?? {})) if (m?.[name]) out[l] = { [field]: m[name] };
    return Object.keys(out).length ? { i18n: out } : {};
  }
  /** Block translations given on BlockSpec.i18n (cards created with cards() or blocks added with appendBlocks). */
  async blockI18n(docId: string, specs: BlockSpec[], blocks: Array<{ id: unknown; kind?: unknown }>) {
    const add: DocI18n = {};
    specs.forEach((spec, i) => {
      const b = blocks[i];
      if (!spec.i18n || !b) return;
      for (const [lang, v] of Object.entries(spec.i18n)) {
        if (!v) continue;
        const s = typeof v === "string" ? { text: v } : v;
        const bt: BlockTranslation = {};
        if (s.title) bt.title = s.title;
        if (s.caption) bt.caption = s.caption;
        if (s.text && b.kind === "text") bt.doc = this.textIn(s.text, lang);
        if (Object.keys(bt).length) ((add[lang] ??= {}).blocks ??= {})[String(b.id)] = bt;
      }
    });
    if (Object.keys(add).length) {
      // Merge block-level translations with whatever the card already has.
      const row = await db.query.documents.findFirst({ where: eq(schema.documents.id, docId), columns: { i18n: true } });
      for (const [lang, tr] of Object.entries(add)) tr.blocks = { ...(row?.i18n?.[lang]?.blocks ?? {}), ...tr.blocks };
      await this.mergeI18n(docId, add);
    }
  }
  private async writeCardI18n(docId: string, s: CardSpec) {
    const row = await db.query.documents.findFirst({ where: eq(schema.documents.id, docId), columns: { content: true, properties: true } });
    const blocks = ((row?.content as { blocks?: Array<{ id: string; title: string; kind: string }> })?.blocks ?? []);
    const props = (row?.properties ?? []) as PropertyEntry[];
    const add: DocI18n = {};
    for (const [lang, tr] of Object.entries(s.i18n ?? {})) {
      if (!tr) continue;
      const t: DocTranslation = {};
      if (tr.title) t.title = tr.title;
      if (tr.aliases?.length) t.aliases = tr.aliases;
      for (const [blockTitle, v] of Object.entries(tr.blocks ?? {})) {
        const b = blocks.find((x) => x.title === blockTitle);
        if (!b) throw new Error(`[samples] ${s.key}: i18n.${lang}.blocks — no block titled "${blockTitle}"`);
        const spec = typeof v === "string" ? { text: v } : v;
        const bt: BlockTranslation = {};
        if (spec.title) bt.title = spec.title;
        if (spec.caption) bt.caption = spec.caption;
        if (spec.text && b.kind === "text") bt.doc = this.textIn(spec.text, lang);
        (t.blocks ??= {})[b.id] = bt;
      }
      for (const [name, v] of Object.entries(tr.props ?? {})) {
        const p = props.find((x) => x.name === name);
        if (!p) throw new Error(`[samples] ${s.key}: i18n.${lang}.props — no property "${name}"`);
        const spec = v && typeof v === "object" && !Array.isArray(v) ? v : { value: v as PropValue };
        (t.props ??= {})[p.id] = { ...(spec.name ? { name: spec.name } : {}), ...(spec.value != null ? { value: spec.value } : {}), ...(spec.options ? { options: spec.options } : {}) };
      }
      add[lang] = t;
    }
    await this.mergeI18n(docId, add);
  }
  private typeRank(t: (typeof this.types)[number]) {
    if (!t.parentId) return t.sort;
    const parent = this.types.find((p) => p.id === t.parentId);
    return 1000 + (parent?.sort ?? 0) * 100 + t.sort;
  }

  /** Type or subtype by name; use "Parent/Sub" when a subtype name exists under several types. */
  type(name: string) {
    const [a, b] = name.toLowerCase().split("/");
    const t = b
      ? this.types.find((x) => x.name.toLowerCase() === b && !!x.parentId && this.types.find((p) => p.id === x.parentId)?.name.toLowerCase() === a)
      : // Same name under several types → root types first, then subtypes in their parent's sidebar order.
        this.types
          .filter((x) => x.name.toLowerCase() === a)
          .sort((x, y) => this.typeRank(x) - this.typeRank(y))[0];
    if (!t) throw new Error(`[samples] no type "${name}" (have: ${this.types.map((x) => x.name).join(", ")})`);
    return t;
  }
  relationship(name: string) {
    const r = this.rels.find((x) => x.name.toLowerCase() === name.toLowerCase() || x.inverseName?.toLowerCase() === name.toLowerCase());
    if (!r) throw new Error(`[samples] no relationship type "${name}" (have: ${this.rels.map((x) => x.name).join(", ")})`);
    return r;
  }
  private register(key: string, id: string, title: string, kind: string) {
    if (this.keys.has(key)) throw new Error(`[samples] duplicate key "${key}"`);
    this.keys.set(key, { id, title, kind });
    return id;
  }

  // ── world ──
  async theme(t: string | Partial<ThemeConfig>) {
    const preset = typeof t === "string" ? THEME_PRESETS.find((p) => p.id === t) : null;
    const base = THEME_PRESETS[0].config;
    const config = preset ? preset.config : { ...base, ...(t as Partial<ThemeConfig>) };
    await db
      .update(schema.worlds)
      .set({ theme: config, themeId: preset?.id ?? null })
      .where(eq(schema.worlds.id, this.worldId));
  }

  async saveSvg(name: string, svg: string, tags: string[] = []) {
    const id = newId();
    const rel = storageKey(this.worldId, `${id}.svg`);
    await storage.put(rel, svg, "image/svg+xml");
    await db.insert(schema.media).values({ id, worldId: this.worldId, uploaderId: this.userId, filename: `${name}.svg`, mime: "image/svg+xml", size: Buffer.byteLength(svg), path: rel, tags });
    return `/media/${id}`;
  }

  /** Save a photo / avatar with its licence (media.source). */
  async saveImage(name: string, img: SampleImage, tags: string[] = []) {
    const saved = await saveBuffer({ worldId: this.worldId, userId: this.userId, data: img.data, mime: img.mime, ext: img.ext, filename: `${name}.${img.ext}`, tags, width: img.width, height: img.height, source: img.source });
    return saved.url;
  }

  /** People-like types → avatar; robots/AIs → robot avatar; everything else → photo. Null = keep the generated art. */
  private async coverImage(s: CardSpec, t: TypeRow | null, root: TypeRow | null, landscape: boolean): Promise<SampleImage | null> {
    const im = this.imagery;
    const listed = im?.cards?.[s.key];
    if (listed !== undefined) this.usedImageryKeys.add(`card:${s.key}`);
    if (listed === false && !s.photo && !s.avatar) return null;
    const names = [t?.name, root?.name].map((n) => (n ?? "").toLowerCase());
    const robot = names.some((n) => /^(ai|synthetic|robot|android|droid)$/.test(n));
    const person = root?.icon === "user-round" || names.some((n) => /^(character|person|people|npc|player character|crew|cast|villain)$/.test(n));
    const photo = s.photo ?? (typeof listed === "string" ? listed : undefined);
    if (s.avatar || (!photo && (robot || person))) {
      const style = s.avatar?.style ?? (robot ? (im?.robot ?? "bottts") : (im?.avatar.style ?? "notionists"));
      return sampleAvatar(style, s.avatar?.seed ?? s.title, im?.avatar.background);
    }
    const query = photo ?? `${t?.name ?? root?.name ?? "landscape"} ${im?.genre ?? ""}`.trim();
    const img = await samplePhoto(query, { variant: "cover", orientation: landscape ? "landscape" : "portrait", used: this.usedPhotos });
    if (!img) noteFallback(`cover ${s.key}`);
    return img;
  }

  /** A photo for a media block / canvas image that is generated art today (imagery-queries.ts `media` / `canvas`). */
  private async artPhoto(kind: "media" | "canvas", key: string, explicit?: string) {
    const q = explicit ?? this.imagery?.[kind]?.[key];
    if (!q) return null;
    this.usedImageryKeys.add(`${kind}:${key}`);
    const img = await samplePhoto(q, { variant: "media", used: this.usedPhotos });
    if (!img) noteFallback(`${kind} ${key}`);
    return img;
  }

  /** Manuscript cover photo (imagery-queries.ts `stories`), unless the spec already has an image. */
  private async storyCover(key: string, cover?: Record<string, unknown>) {
    const q = this.imagery?.stories?.[key];
    if (!q || cover?.imageUrl) return cover;
    this.usedImageryKeys.add(`story:${key}`);
    const img = await samplePhoto(q, { variant: "cover", orientation: "portrait", used: this.usedPhotos });
    if (!img) {
      noteFallback(`story ${key}`);
      return cover;
    }
    return { ...(cover ?? {}), imageUrl: await this.saveImage(`${key}-cover`, img, ["cover", "story"]) };
  }

  async folder(name: string, parent?: string) {
    if (this.folders.has(name)) return this.folders.get(name)!;
    const id = newId();
    await db.insert(schema.folders).values({ id, worldId: this.worldId, name, parentId: parent ? this.folders.get(parent) ?? null : null, sort: this.folders.size });
    this.folders.set(name, id);
    return id;
  }

  async calendar(preset: Record<string, unknown>) {
    const w = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, this.worldId), columns: { calendarPresets: true } });
    await db
      .update(schema.worlds)
      .set({ calendarPresets: [...((w?.calendarPresets as any[]) ?? []), preset] as any })
      .where(eq(schema.worlds.id, this.worldId));
  }

  // ── periods (temporal mode) ──
  private periodIds = new Map<string, string>();

  /** Turn on temporal mode and create the world's periods (in time order; no `end` = until the next one starts). */
  async periods(spec: {
    granularity?: "year" | "month" | "day";
    periods: Array<{ key: string; name: string; start: [number, number?, number?]; end?: [number, number?, number?]; color?: string }>;
  }) {
    const w = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, this.worldId), columns: { preferences: true } });
    await db
      .update(schema.worlds)
      .set({ preferences: { ...w!.preferences, temporal: { enabled: true, granularity: spec.granularity ?? "year" } } })
      .where(eq(schema.worlds.id, this.worldId));
    for (const [i, p] of spec.periods.entries()) {
      if (this.periodIds.has(p.key)) throw new Error(`[samples] duplicate period "${p.key}"`);
      const id = newId();
      await db.insert(schema.epochs).values({
        id,
        worldId: this.worldId,
        name: p.name,
        startYear: p.start[0],
        startMonth: p.start[1] ?? null,
        startDay: p.start[2] ?? null,
        endYear: p.end?.[0] ?? null,
        endMonth: p.end?.[1] ?? null,
        endDay: p.end?.[2] ?? null,
        color: p.color ?? EPOCH_COLORS[i % EPOCH_COLORS.length],
        sort: i,
      });
      this.periodIds.set(p.key, id);
    }
  }

  period(key: string) {
    const id = this.periodIds.get(key);
    if (!id) throw new Error(`[samples] unknown period "${key}" (call w.periods() first; have: ${[...this.periodIds.keys()].join(", ") || "none"})`);
    return id;
  }

  /**
   * Property values per period: `{ "Relationship status": { t1: "Crushing", fest: "Dating" } }` — each holds from
   * that period on (inherited forward); the card's `props` value stays the default. Card references use "@key".
   */
  async propsOverTime(cardKey: string, values: Record<string, Record<string, PropValue>>) {
    const id = this.id(cardKey);
    const row = await db.query.documents.findFirst({ where: eq(schema.documents.id, id), columns: { properties: true } });
    const props = (row?.properties ?? []) as PropertyEntry[];
    const toId = (v: string) => (v.startsWith("@") ? this.id(v.slice(1)) : v);
    for (const [name, perPeriod] of Object.entries(values)) {
      const p = props.find((x) => x.name === name);
      if (!p) throw new Error(`[samples] "${cardKey}" has no property "${name}" (have: ${props.map((x) => x.name).join(", ")})`);
      p.temporal = Object.entries(perPeriod).map(([periodKey, raw]) => {
        let value: PropValue = raw;
        if (p.kind === "card" && typeof raw === "string") value = toId(raw);
        if (p.kind === "cards" && Array.isArray(raw)) value = raw.map(toId);
        if (p.kind === "select" && typeof raw === "string" && p.options?.length && !p.options.includes(raw))
          throw new Error(`[samples] "${cardKey}".${name}: "${raw}" is not one of ${p.options.join(", ")}`);
        return { sinceEpochId: this.period(periodKey), value };
      });
    }
    await db.update(schema.documents).set({ properties: props }).where(eq(schema.documents.id, id));
  }

  // ── cards ──
  private propsFor(typeId: string | null, values: Record<string, PropValue> = {}): PropertyEntry[] {
    if (!typeId) return [];
    const t = this.types.find((x) => x.id === typeId)!;
    const root = t.parentId ? this.types.find((x) => x.id === t.parentId) : null;
    const defs = [...(root?.properties ?? []), ...t.properties];
    const toId = (v: string) => (v.startsWith("@") ? this.id(v.slice(1)) : v);
    const known = new Set(defs.map((d) => d.name));
    for (const k of Object.keys(values)) if (!known.has(k)) throw new Error(`[samples] type "${t.name}" has no property "${k}" (have: ${[...known].join(", ")})`);
    return defs.map((d) => {
      const raw = values[d.name];
      let value: PropValue = raw ?? (d.kind === "cards" || d.kind === "tags" ? [] : null);
      if (d.kind === "card" && typeof raw === "string") value = toId(raw);
      if (d.kind === "cards" && Array.isArray(raw)) value = raw.map(toId);
      return { ...d, fromType: true, value };
    });
  }

  /** Create cards (all rows first, so text and properties can reference any of them). */
  async cards(specs: CardSpec[]) {
    const created: Array<{ spec: CardSpec; id: string; typeId: string | null }> = [];
    for (const s of specs) {
      const typeId = s.type ? this.type(s.type).id : null;
      const id = await createDocument({
        ...this.base,
        kind: "card",
        title: s.title,
        typeId,
        aliases: s.aliases ?? [],
        folderId: s.folder ? await this.folder(s.folder) : null,
      });
      this.register(s.key, id, s.title, "card");
      const trTitles = Object.fromEntries(Object.entries(s.i18n ?? {}).flatMap(([l, v]) => (v?.title ? [[l, v.title]] : [])));
      if (Object.keys(trTitles).length) this.trTitles.set(s.key, trTitles);
      created.push({ spec: s, id, typeId });
    }
    for (const { spec: s, id, typeId } of created) {
      const t = typeId ? this.types.find((x) => x.id === typeId) : null;
      const root = t?.parentId ? this.types.find((x) => x.id === t.parentId) : t;
      const landscape = ((t?.settings ?? root?.settings)?.imageOrientation ?? "portrait") === "landscape";
      const set: Record<string, unknown> = { properties: this.propsFor(typeId, s.props), hidden: !!s.hidden };
      if (s.icon) set.icon = s.icon;
      if (s.parent) set.parentId = this.id(s.parent);
      if (s.cover !== false) {
        const img = await this.coverImage(s, t ?? null, root ?? null, landscape);
        set.coverUrl = img
          ? await this.saveImage(s.key, img, ["cover"])
          : await this.saveSvg(s.key, coverSvg(s.title, s.cover ?? s.title.replace(/^The /, "")[0], this.palette, landscape), ["cover"]);
        set.coverOrientation = landscape ? "landscape" : "portrait";
      }
      await db.update(schema.documents).set(set).where(eq(schema.documents.id, id));
      // Block content may embed maps/timelines created later → write it in finish().
      if (s.blocks?.length) this.deferred.push(() => this.writeBlocks(id, s.blocks!, s.key));
      // Translations after the blocks exist (block titles → ids) and every card key is known.
      if (s.i18n) this.deferred.push(() => this.writeCardI18n(id, s));
    }
  }

  private async writeBlocks(docId: string, specs: BlockSpec[], cardKey = "") {
    const blocks = await Promise.all(
      specs.map(async (b, i) => {
        const common = { id: newId(), title: b.title, sort: i + 1 };
        if ("text" in b) return { ...common, kind: "text", doc: this.text(b.text), hidden: b.hidden, hideTitle: b.hideTitle, collapsed: b.collapsed };
        if ("embed" in b) {
          const hit = this.keys.get(b.embed);
          if (!hit) throw new Error(`[samples] embed of unknown key "${b.embed}"`);
          if (hit.kind === "card" || hit.kind === "story") throw new Error(`[samples] cards can't embed a ${hit.kind} ("${b.embed}")`);
          // map/canvas/timeline/tree/note keep their own block kind; anything else (tool documents) is a generic "doc" embed.
          return { ...common, kind: CARD_EMBED_KINDS.has(hit.kind) ? hit.kind : "doc", docId: hit.id, hideTitle: b.hideTitle };
        }
        if ("tool" in b) return { ...common, kind: "tool", data: { tool: b.tool, ...b.data } };
        const photo = b.media.url ? null : await this.artPhoto("media", `${cardKey}/${b.title}`, b.media.photo);
        if (photo) return { ...common, kind: "media", data: { src: await this.saveImage(`${cardKey}-${slugify(b.title) || "image"}`, photo, ["media"]), mime: photo.mime, caption: b.media.caption ?? "" } };
        const src = b.media.url ?? (b.media.svg ? await this.saveSvg(`${b.title || "image"}`, b.media.svg, ["media"]) : "");
        return { ...common, kind: "media", data: { src, mime: "image/svg+xml", caption: b.media.caption ?? "" } };
      }),
    );
    await db.update(schema.documents).set({ content: { blocks } }).where(eq(schema.documents.id, docId));
    // Block-level translations (BlockSpec.i18n); CardSpec.i18n.blocks is applied afterwards in writeCardI18n.
    await this.blockI18n(docId, specs, blocks);
  }

  /** Merge translations into a document's documents.i18n (public for prototype helpers like toolsTour). */
  async addTranslations(docId: string, add: DocI18n) {
    await this.mergeI18n(docId, add);
  }

  // ── generic documents ──
  async doc(key: string, kind: DocKind, title: string, content: Record<string, unknown>, opts: { folder?: string; toolSlug?: string; parent?: string } = {}) {
    const id = await createDocument({
      ...this.base,
      kind,
      title,
      content,
      folderId: opts.folder ? await this.folder(opts.folder) : null,
      parentId: opts.parent ? this.id(opts.parent) : null,
      toolId: opts.toolSlug ? `tool_${opts.toolSlug}` : null,
    });
    return this.register(key, id, title, kind);
  }

  /** A note; its text is written in finish(), so it may mention anything created later. */
  async note(key: string, title: string, md: string, opts: { folder?: string; i18n?: LangMap<{ title?: string; text?: string }> } = {}) {
    const id = await this.doc(key, "note", title, { type: "doc", content: [{ type: "paragraph" }] }, { folder: opts.folder });
    this.deferred.push(async () => {
      await db.update(schema.documents).set({ content: this.text(md) }).where(eq(schema.documents.id, id));
      if (opts.i18n)
        await this.mergeI18n(
          id,
          Object.fromEntries(Object.entries(opts.i18n).flatMap(([l, v]) => (v ? [[l, { ...(v.title ? { title: v.title } : {}), ...(v.text ? { body: this.textIn(v.text, l) } : {}) }]] : []))),
        );
    });
    return id;
  }

  /** Public story links stay the same across re-seeds: /read|play/<title-slug> (or <title>-<world> if taken). */
  async stableStorySlug(storyId: string, title: string) {
    const want = slugify(title);
    const taken = await db.query.stories.findFirst({ where: eq(schema.stories.publishSlug, want), columns: { id: true } });
    let slug = want;
    if (taken && taken.id !== storyId) {
      const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, this.worldId), columns: { slug: true } });
      slug = `${want}-${world!.slug}`;
    }
    await db.update(schema.stories).set({ publishSlug: slug }).where(eq(schema.stories.id, storyId));
  }

  /** An image map drawn from one of the original map templates (or your own SVG). Coordinates are 0..1 fractions. */
  async imageMap(spec: {
    key: string;
    title: string;
    template?: string;
    svg?: { svg: string; width: number; height: number };
    layers?: string[];
    pins?: PinSpec[];
    zones?: Array<{ points: Array<[number, number]>; label: string; card?: string; color: string; opacity?: number; pattern?: "none" | "hatch" | "dots" | "cross"; layer?: string; i18n?: LangMap<string> }>;
    labels?: Array<{ at: [number, number]; text: string; size?: "sm" | "md" | "lg" | number; color?: string; font?: string; italic?: boolean; bold?: boolean; rotation?: number; layer?: string; i18n?: LangMap<string> }>;
    paths?: Array<{ points: Array<[number, number]>; label?: string; card?: string; color: string; width?: number; dash?: "solid" | "dashed" | "dotted"; layer?: string; i18n?: LangMap<string> }>;
    folder?: string;
    /** Map title per language; `layers` translates layer names ({ [defaultName]: translated }). */
    i18n?: LangMap<{ title?: string; layers?: Record<string, string> }>;
  }) {
    const tpl = spec.template ? MAP_TEMPLATES.find((t) => t.id === spec.template) : null;
    if (spec.template && !tpl) throw new Error(`[samples] no map template "${spec.template}"`);
    const svg = spec.svg ?? { svg: templateSvg(tpl!), width: tpl!.width, height: tpl!.height };
    const url = await this.saveSvg(`${spec.key}-map`, svg.svg, ["map"]);
    const W = svg.width;
    const H = svg.height;
    const layerIds = ["base", ...(spec.layers ?? [])];
    const lid = (name?: string) => (name ? `layer-${layerIds.indexOf(name)}` : "base");
    const layerNamesI18n = Object.fromEntries(Object.entries(spec.i18n ?? {}).map(([l, v]) => [l, v?.layers]));
    const layers = Object.fromEntries(
      layerIds.map((name, i) => {
        const id = i === 0 ? "base" : `layer-${i}`;
        return [id, { id, name: i === 0 ? "Base" : name, visible: true, sort: i, ...(i ? this.namedI18n(name, layerNamesI18n) : {}) }];
      }),
    );
    const content = {
      background: { url, width: W, height: H },
      layers,
      pins: Object.fromEntries(
        (spec.pins ?? []).map((p, i) => {
          const id = `p${i + 1}`;
          return [
            id,
            {
              id,
              layerId: lid(p.layer),
              x: Math.round(p.at[0] * W),
              y: Math.round(p.at[1] * H),
              label: p.label,
              cardId: p.card ? this.id(p.card) : null,
              childMapId: p.childMap ? this.id(p.childMap) : null,
              icon: p.icon ?? "map-pin",
              color: p.color ?? "#fbbf24",
              size: p.size ?? "md",
              ...this.elementI18n(p.i18n, "label"),
            },
          ];
        }),
      ),
      zones: Object.fromEntries(
        (spec.zones ?? []).map((z, i) => {
          const id = `z${i + 1}`;
          return [
            id,
            {
              id,
              layerId: lid(z.layer),
              label: z.label,
              cardId: z.card ? this.id(z.card) : null,
              color: z.color,
              opacity: z.opacity ?? 0.25,
              pattern: z.pattern ?? "none",
              points: z.points.map(([x, y]) => [Math.round(x * W), Math.round(y * H)]),
              ...this.elementI18n(z.i18n, "label"),
            },
          ];
        }),
      ),
      labels: Object.fromEntries(
        (spec.labels ?? []).map((l, i) => {
          const id = `l${i + 1}`;
          return [
            id,
            {
              id,
              layerId: lid(l.layer),
              x: Math.round(l.at[0] * W),
              y: Math.round(l.at[1] * H),
              text: l.text,
              size: l.size ?? "md",
              color: l.color ?? "#f5f5f4",
              font: l.font ?? "Fraunces",
              bold: !!l.bold,
              italic: !!l.italic,
              rotation: l.rotation ?? 0,
              ...this.elementI18n(l.i18n, "text"),
            },
          ];
        }),
      ),
      paths: Object.fromEntries(
        (spec.paths ?? []).map((pt, i) => {
          const id = `r${i + 1}`;
          return [
            id,
            {
              id,
              layerId: lid(pt.layer),
              label: pt.label ?? "",
              cardId: pt.card ? this.id(pt.card) : null,
              color: pt.color,
              width: pt.width ?? 4,
              dash: pt.dash ?? "solid",
              points: pt.points.map(([x, y]) => [Math.round(x * W), Math.round(y * H)]),
              ...this.elementI18n(pt.i18n, "label"),
            },
          ];
        }),
      ),
    };
    const mapId = await this.doc(spec.key, "map", spec.title, content, { folder: spec.folder });
    await this.titleI18n(mapId, spec.i18n);
    return mapId;
  }

  /**
   * A real-world map (MapLibre + OpenFreeMap) with one of the style presets:
   * atlas, parchment, crime-city, neon, voxel, blueprint, ink-wash, hologram, modern.
   * Coordinates are [longitude, latitude].
   */
  async worldMap(spec: {
    key: string;
    title: string;
    preset: string;
    style?: Partial<Omit<StyleRecipe, "groups" | "preset">> & { groups?: Partial<StyleRecipe["groups"]> };
    camera: { center: [number, number]; zoom: number; bearing?: number; pitch?: number };
    bounds?: [[number, number], [number, number]];
    layers?: string[];
    pins?: Array<{ at: [number, number]; label: string; card?: string; icon?: string; color?: string; size?: "sm" | "md" | "lg"; layer?: string; i18n?: LangMap<string> }>;
    zones?: Array<{ points: Array<[number, number]>; label: string; card?: string; color: string; opacity?: number; pattern?: "none" | "hatch" | "dots" | "cross"; layer?: string; i18n?: LangMap<string> }>;
    paths?: Array<{ points: Array<[number, number]>; label?: string; card?: string; color: string; width?: number; dash?: "solid" | "dashed" | "dotted"; layer?: string; i18n?: LangMap<string> }>;
    labels?: Array<{ at: [number, number]; text: string; size?: "sm" | "md" | "lg" | number; color?: string; font?: string; italic?: boolean; bold?: boolean; i18n?: LangMap<string> }>;
    folder?: string;
    /** Map title per language; `layers` translates layer names ({ [defaultName]: translated }). */
    i18n?: LangMap<{ title?: string; layers?: Record<string, string> }>;
  }) {
    const recipe = presetRecipe(spec.preset);
    if (recipe.preset !== spec.preset) throw new Error(`[samples] no world style preset "${spec.preset}"`);
    const { groups, ...rest } = spec.style ?? {};
    const worldStyle: StyleRecipe = { ...recipe, ...rest, groups: { ...recipe.groups } };
    for (const [k, g] of Object.entries(groups ?? {})) (worldStyle.groups as any)[k] = { ...(worldStyle.groups as any)[k], ...g };
    const layerNames = spec.layers ?? [];
    const layerNamesI18n = Object.fromEntries(Object.entries(spec.i18n ?? {}).map(([l, v]) => [l, v?.layers]));
    const layers = Object.fromEntries([
      ["base", { id: "base", name: "Base", visible: true, sort: 0 }],
      ...layerNames.map((n, i) => [`layer-${i + 1}`, { id: `layer-${i + 1}`, name: n, visible: true, sort: i + 1, ...this.namedI18n(n, layerNamesI18n) }]),
    ]);
    const lids = (n?: string) => (n ? [`layer-${layerNames.indexOf(n) + 1}`] : []);
    const col = <T,>(items: T[] | undefined, prefix: string, fn: (x: T, id: string, i: number) => Record<string, unknown>) =>
      Object.fromEntries((items ?? []).map((x, i) => [`${prefix}${i + 1}`, fn(x, `${prefix}${i + 1}`, i)]));
    const content = {
      base: "world",
      background: null,
      worldStyle,
      worldCamera: { center: spec.camera.center, zoom: spec.camera.zoom, bearing: spec.camera.bearing ?? 0, pitch: spec.camera.pitch ?? 0 },
      ...(spec.bounds ? { worldBounds: spec.bounds } : {}),
      layers,
      pins: col(spec.pins, "p", (p, id, i) => ({ id, layerIds: lids(p.layer), x: p.at[0], y: p.at[1], label: p.label, cardId: p.card ? this.id(p.card) : null, icon: p.icon ?? "map-pin", color: p.color ?? "#fbbf24", size: p.size ?? "md", z: i + 100, ...this.elementI18n(p.i18n, "label") })),
      zones: col(spec.zones, "z", (z, id, i) => ({ id, layerIds: lids(z.layer), points: z.points, label: z.label, cardId: z.card ? this.id(z.card) : null, color: z.color, opacity: z.opacity ?? 0.3, pattern: z.pattern ?? "none", z: i + 1, ...this.elementI18n(z.i18n, "label") })),
      paths: col(spec.paths, "r", (r, id, i) => ({ id, layerIds: lids(r.layer), points: r.points, label: r.label ?? "", cardId: r.card ? this.id(r.card) : null, color: r.color, width: r.width ?? 4, dash: r.dash ?? "solid", z: i + 50, ...this.elementI18n(r.i18n, "label") })),
      labels: col(spec.labels, "l", (l, id) => ({ id, layerIds: [], x: l.at[0], y: l.at[1], text: l.text, font: l.font ?? "Fraunces", size: l.size ?? "md", color: l.color ?? "#1f2937", bold: !!l.bold, italic: !!l.italic, rotation: 0, ...this.elementI18n(l.i18n, "text") })),
      floors: {},
      walls: {},
      fixtures: {},
    };
    const worldMapId = await this.doc(spec.key, "map", spec.title, content, { folder: spec.folder });
    await this.titleI18n(worldMapId, spec.i18n);
    return worldMapId;
  }

  /**
   * An indoor floor plan from one or more floor-plan templates (each template's floors are appended) and/or
   * your own PlanBuilder drawing. `rooms` links rooms (by their label, case-insensitive) to cards; `renameFloors`
   * renames floors in order. Templates: classroom, school-hallway, school-rooftop, cafe, apartment, house,
   * office-floor, tavern, dungeon, spaceship-deck — see app/features/map/indoor/templates.ts.
   */
  async indoorPlan(spec: {
    key: string;
    title: string;
    templates?: string[];
    draw?: (b: PlanBuilder) => void;
    theme?: PlanTheme;
    renameFloors?: string[];
    rooms?: Record<string, string>;
    pins?: Array<{ at: [number, number]; label: string; card?: string; icon?: string; color?: string; floor?: number; i18n?: LangMap<string> }>;
    folder?: string;
    /**
     * Per language: plan title, floor names in order, and room/label texts by their default-language text
     * (case-insensitive) — e.g. { id: { title: "Denah sekolah", floors: ["Lantai dasar"], rooms: { Library: "Perpustakaan" } } }.
     */
    i18n?: LangMap<{ title?: string; floors?: string[]; rooms?: Record<string, string> }>;
  }) {
    const parts: IndoorPlanData[] = [];
    for (const id of spec.templates ?? []) {
      const t = INDOOR_TEMPLATES.find((x) => x.id === id);
      if (!t) throw new Error(`[samples] no floor-plan template "${id}" (have: ${INDOOR_TEMPLATES.map((x) => x.id).join(", ")})`);
      parts.push(t.build());
    }
    if (spec.draw) {
      const b = new PlanBuilder({ theme: spec.theme ?? parts[0]?.plan.theme ?? "paper" });
      spec.draw(b);
      parts.push(b.build());
    }
    if (!parts.length) throw new Error(`[samples] indoorPlan "${spec.title}" needs templates or draw()`);
    const plan = { ...parts[0].plan, theme: spec.theme ?? parts[0].plan.theme, width: Math.max(...parts.map((p) => p.plan.width)), height: Math.max(...parts.map((p) => p.plan.height)) };
    const floors = parts.flatMap((p) => p.floors).map((f, i) => ({ ...f, sort: i, name: spec.renameFloors?.[i] ?? f.name }));
    const zones = parts.flatMap((p) => p.zones);
    const rooms = new Map(Object.entries(spec.rooms ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
    const linked = new Set<string>();
    for (const z of zones) {
      const key = rooms.get((z.label ?? "").toLowerCase());
      if (key) {
        z.cardId = this.id(key);
        linked.add((z.label ?? "").toLowerCase());
      }
    }
    for (const name of rooms.keys()) if (!linked.has(name)) throw new Error(`[samples] indoorPlan "${spec.title}": no room labelled "${name}" (have: ${zones.map((z) => z.label).join(", ")})`);
    const pins = [
      ...parts.flatMap((p) => p.pins),
      ...(spec.pins ?? []).map((p, i) => ({ id: `sp${i + 1}`, floorId: floors[p.floor ?? 0]?.id ?? floors[0].id, layerIds: [], x: p.at[0], y: p.at[1], label: p.label, cardId: p.card ? this.id(p.card) : null, icon: p.icon ?? "map-pin", color: p.color ?? "#f97316", size: "md" as const, z: 1000 + i, ...this.elementI18n(p.i18n, "label") })),
    ];
    // Translations: floor names by position, room (zone) labels and plan labels by their default text.
    const tr = Object.entries(spec.i18n ?? {});
    const roomMaps = Object.fromEntries(tr.map(([l, v]) => [l, Object.fromEntries(Object.entries(v?.rooms ?? {}).map(([k, x]) => [k.toLowerCase(), x]))]));
    const floorsOut = floors.map((f, i) => {
      const fi = Object.fromEntries(tr.flatMap(([l, v]) => (v?.floors?.[i] ? [[l, { name: v.floors[i] }]] : [])));
      return Object.keys(fi).length ? { ...f, i18n: fi } : f;
    });
    const withRoomI18n = <T extends Record<string, unknown>>(x: T, field: "label" | "text"): T => {
      const text = String(x[field] ?? "").toLowerCase();
      const out = Object.fromEntries(tr.flatMap(([l]) => (roomMaps[l]?.[text] ? [[l, { [field]: roomMaps[l][text] }]] : [])));
      return Object.keys(out).length ? { ...x, i18n: out } : x;
    };
    const byId = <T extends { id: string }>(xs: T[]) => Object.fromEntries(xs.map((x) => [x.id, x]));
    const content = {
      base: "indoor",
      background: null,
      plan,
      layers: { base: { id: "base", name: "Base", visible: true, sort: 0 } },
      floors: byId(floorsOut),
      zones: byId(zones.map((z) => withRoomI18n(z as typeof z & Record<string, unknown>, "label"))),
      walls: byId(parts.flatMap((p) => p.walls)),
      fixtures: byId(parts.flatMap((p) => p.fixtures)),
      labels: byId(parts.flatMap((p) => p.labels).map((l) => withRoomI18n(l as typeof l & Record<string, unknown>, "text"))),
      pins: byId(pins),
      paths: {},
    };
    const planId = await this.doc(spec.key, "map", spec.title, content, { folder: spec.folder });
    await this.titleI18n(planId, spec.i18n);
    return planId;
  }

  /** A timeline on the Earth calendar (or a calendar preset object). */
  async timeline(spec: {
    key: string;
    title: string;
    calendar?: Record<string, unknown>;
    granularity?: "year" | "month" | "day" | "hour";
    lanes?: string[];
    items: Array<{
      type?: "event" | "age";
      title: string;
      start: { year: number; month?: number; day?: number; hour?: number };
      end?: { year: number; month?: number; day?: number; hour?: number };
      color?: string;
      icon?: string;
      cards?: string[];
      lane?: string;
      description?: string;
      /** Translated title/description per language. */
      i18n?: LangMap<{ title?: string; description?: string }>;
    }>;
    folder?: string;
    /** Timeline title per language; `lanes` translates lane names ({ [defaultName]: translated }). */
    i18n?: LangMap<{ title?: string; lanes?: Record<string, string> }>;
  }) {
    const laneNamesI18n = Object.fromEntries(Object.entries(spec.i18n ?? {}).map(([l, v]) => [l, v?.lanes]));
    const lanes = Object.fromEntries((spec.lanes ?? []).map((name, i) => [`lane${i + 1}`, { id: `lane${i + 1}`, name, sort: i, ...this.namedI18n(name, laneNamesI18n) }]));
    const laneId = (name?: string) => (name ? `lane${(spec.lanes ?? []).indexOf(name) + 1}` : null);
    const items = Object.fromEntries(
      spec.items.map((it, i) => {
        const id = `t${i + 1}`;
        return [
          id,
          {
            id,
            type: it.type ?? (it.end ? "age" : "event"),
            title: it.title,
            description: it.description ?? "",
            start: it.start,
            end: it.end ?? null,
            color: it.color ?? "#a78bfa",
            icon: it.icon ?? "circle",
            cardIds: (it.cards ?? []).map((k) => this.id(k)),
            laneId: laneId(it.lane),
            ...(it.i18n ? { i18n: it.i18n } : {}),
          },
        ];
      }),
    );
    const tlId = await this.doc(spec.key, "timeline", spec.title, { calendar: spec.calendar ?? EARTH, granularity: spec.granularity ?? "year", items, lanes }, { folder: spec.folder });
    await this.titleI18n(tlId, spec.i18n);
    return tlId;
  }

  /** A relation tree. Edge `rel` is a relationship-type name from the kit (or its inverse name). */
  async tree(spec: {
    key: string;
    title: string;
    variants?: string[];
    nodes: Array<{ id: string; card?: string; name?: string; at: [number, number]; deceased?: boolean; variant?: string; i18n?: LangMap<string> }>;
    /** `since` / `until`: period keys (w.periods) — holds from the start of `since` through the end of `until`. */
    edges: Array<{ from: string; to: string; rel: string; label?: string; variant?: string; i18n?: LangMap<string>; since?: string; until?: string }>;
    notes?: Array<{ at: [number, number]; text: string; color?: string; i18n?: LangMap<string> }>;
    folder?: string;
    /** Tree title per language; `variants` translates variant names ({ Main: "Utama", … }). */
    i18n?: LangMap<{ title?: string; variants?: Record<string, string> }>;
  }) {
    const variants = ["Main", ...(spec.variants ?? [])];
    const vid = (name?: string) => (name ? `v${variants.indexOf(name)}` : "v0");
    const variantNamesI18n = Object.fromEntries(Object.entries(spec.i18n ?? {}).map(([l, v]) => [l, v?.variants]));
    // The editor shows an edge wherever both of its people are visible, so a variant's edges between Main people
    // would show up in Main too. A variant that declares no people of its own is therefore an alternate version of
    // the whole tree (like "Duplicate variant" in the editor): it gets a copy of every Main person and edge, and its
    // own edges connect those copies.
    const withOwnPeople = new Set(spec.nodes.flatMap((n) => (n.variant ? [n.variant] : [])));
    const copied = (spec.variants ?? []).filter((v) => !withOwnPeople.has(v));
    const copyOf = (id: string, v: string) => `${id}-${vid(v)}`;
    const mainNodes = spec.nodes.filter((n) => !n.variant);
    const mainEdges = spec.edges.filter((e) => !e.variant);
    const allNodes = [...spec.nodes, ...copied.flatMap((v) => mainNodes.map((n) => ({ ...n, id: copyOf(n.id, v), variant: v })))];
    const allEdges = [
      ...spec.edges.map((e) => (e.variant && copied.includes(e.variant) ? { ...e, from: copyOf(e.from, e.variant), to: copyOf(e.to, e.variant) } : e)),
      ...copied.flatMap((v) => mainEdges.map((e) => ({ ...e, from: copyOf(e.from, v), to: copyOf(e.to, v), variant: v }))),
    ];
    const nodes = Object.fromEntries(
      allNodes.map((n) => [
        n.id,
        { id: n.id, x: n.at[0], y: n.at[1], name: n.name ?? "", cardId: n.card ? this.id(n.card) : null, variantId: vid(n.variant), deceased: !!n.deceased, ...this.elementI18n(n.i18n, "name") },
      ]),
    );
    const edges = Object.fromEntries(
      allEdges.map((e, i) => {
        const r = this.relationship(e.rel);
        const id = `e${i + 1}`;
        const periods = { ...(e.since ? { sinceEpochId: this.period(e.since) } : {}), ...(e.until ? { untilEpochId: this.period(e.until) } : {}) };
        return [id, { id, source: e.from, target: e.to, label: e.label ?? r.name, lineStyle: r.lineStyle, variantId: vid(e.variant), relationshipTypeId: r.id, ...periods, ...this.elementI18n(e.i18n, "label") }];
      }),
    );
    const texts = Object.fromEntries(
      (spec.notes ?? []).map((t, i) => [`n${i + 1}`, { id: `n${i + 1}`, x: t.at[0], y: t.at[1], text: t.text, color: t.color ?? "#fde68a", w: 220, variantId: "v0", ...this.elementI18n(t.i18n, "text") }]),
    );
    const treeId = await this.doc(
      spec.key,
      "tree",
      spec.title,
      {
        nodes,
        edges,
        variants: Object.fromEntries(variants.map((name, i) => [`v${i}`, { id: `v${i}`, name, sort: i, ...this.namedI18n(name, variantNamesI18n) }])),
        strokes: {},
        texts,
        activeVariant: "v0",
      },
      { folder: spec.folder },
    );
    await this.titleI18n(treeId, spec.i18n);
    return treeId;
  }

  async canvas(spec: {
    key: string;
    title: string;
    nodes: Array<{
      id: string;
      type: "card" | "text" | "section" | "image";
      at: [number, number];
      w?: number;
      h?: number;
      card?: string;
      text?: string;
      color?: string;
      title?: string;
      parent?: string;
      sticky?: boolean;
      svg?: string;
      photo?: string;
      /** Translated text (text/sticky nodes) and title (sections) per language. */
      i18n?: LangMap<{ text?: string; title?: string }>;
    }>;
    edges?: Array<{ from: string; to: string; label?: string; style?: "solid" | "dashed" | "dotted"; arrow?: "none" | "end" | "both"; color?: string; i18n?: LangMap<string> }>;
    folder?: string;
    /** Canvas title per language. */
    i18n?: LangMap<{ title?: string }>;
  }) {
    const nodes: Record<string, unknown> = {};
    for (const [i, n] of spec.nodes.entries()) {
      nodes[n.id] = {
        id: n.id,
        type: n.type,
        x: n.at[0],
        y: n.at[1],
        w: n.w ?? (n.type === "card" ? 220 : n.type === "section" ? 600 : 240),
        h: n.h ?? (n.type === "card" ? 280 : n.type === "section" ? 420 : 120),
        cardId: n.card ? this.id(n.card) : null,
        text: n.text,
        color: n.color ?? null,
        title: n.title,
        parentId: n.parent ?? null,
        sticky: n.sticky,
        src: await (async () => {
          const photo = n.type === "image" ? await this.artPhoto("canvas", `${spec.key}/${n.id}`, n.photo) : null;
          if (photo) return this.saveImage(`${spec.key}-${n.id}`, photo, ["canvas"]);
          return n.svg ? this.saveSvg(`${spec.key}-${n.id}`, n.svg, ["canvas"]) : null;
        })(),
        z: n.type === "section" ? 0 : i + 1,
        ...this.elementI18nObj(n.i18n),
      };
    }
    const edges = Object.fromEntries(
      (spec.edges ?? []).map((e, i) => [
        `k${i + 1}`,
        { id: `k${i + 1}`, source: e.from, target: e.to, label: e.label ?? "", style: e.style ?? "solid", arrow: e.arrow ?? "end", color: e.color ?? null, ...this.elementI18n(e.i18n, "label") },
      ]),
    );
    const canvasId = await this.doc(spec.key, "canvas", spec.title, { nodes, edges, strokes: {}, viewport: { x: 0, y: 0, zoom: 0.8 } }, { folder: spec.folder });
    await this.titleI18n(canvasId, spec.i18n);
    return canvasId;
  }

  /** A branching conversation (Dialogue tool). Speakers are card keys or plain names. */
  async dialogue(spec: {
    key: string;
    title: string;
    nodes: Array<{
      id: string;
      speaker: string;
      line: string;
      at: [number, number];
      /** Translated line per language. */
      i18n?: LangMap<string>;
      /** Choice `i18n`: translated choice text per language. */
      choices?: Array<{ text: string; to: string | null; i18n?: LangMap<string> }>;
    }>;
    start: string;
    folder?: string;
    /** Dialogue title per language. */
    i18n?: LangMap<{ title?: string }>;
  }) {
    const nodes = Object.fromEntries(
      spec.nodes.map((n) => {
        const card = this.keys.get(n.speaker);
        return [
          n.id,
          {
            id: n.id,
            x: n.at[0],
            y: n.at[1],
            speaker: card ? card.title : n.speaker,
            speakerCardId: card ? card.id : null,
            line: n.line,
            choices: (n.choices ?? []).map((c, i) => ({ id: `${n.id}c${i}`, text: c.text, targetId: c.to, ...this.elementI18n(c.i18n, "text") })),
            ...this.elementI18n(n.i18n, "line"),
          },
        ];
      }),
    );
    const dialogueId = await this.doc(spec.key, "dialogue", spec.title, { nodes, startId: spec.start }, { folder: spec.folder, toolSlug: "dialogue" });
    await this.titleI18n(dialogueId, spec.i18n);
    return dialogueId;
  }

  // ── Manuscript (linear manuscript) ──
  async story(spec: {
    key: string;
    title: string;
    subtitle?: string;
    author?: string;
    cover?: Record<string, unknown>;
    chapters: Array<{ title: string; text: string; publish?: boolean; i18n?: LangMap<{ title?: string; text?: string }> }>;
    notes?: Array<{ title: string; text: string; chapter?: number; i18n?: LangMap<{ title?: string; text?: string }> }>;
    /** Title / subtitle / description per content language (stories.i18n). */
    i18n?: LangMap<{ title?: string; subtitle?: string; description?: string }>;
  }) {
    const actor = this.base;
    const world = { ownerId: this.userId };
    const storyId = await createStory(actor, world, { title: spec.title, subtitle: spec.subtitle, author: spec.author, cover: (await this.storyCover(spec.key, spec.cover)) as any });
    if (spec.i18n) await db.update(schema.stories).set({ i18n: this.metaI18n(spec.i18n, ["title", "subtitle", "description"]) }).where(eq(schema.stories.id, storyId));
    const rows = async () => (await db.select().from(schema.chapters).where(eq(schema.chapters.storyId, storyId))).sort((a, b) => a.sort - b.sort);
    for (let i = 1; i < spec.chapters.length; i++) await createChapter(actor, storyId, { title: spec.chapters[i].title });
    const chapters = await rows();
    for (const [i, ch] of chapters.entries()) {
      const s = spec.chapters[i];
      await db.update(schema.chapters).set({ title: s.title }).where(eq(schema.chapters.id, ch.id));
      await db.update(schema.documents).set({ content: this.text(s.text) }).where(eq(schema.documents.id, ch.currentDraftId!));
      if (s.i18n) {
        // Title → chapters.i18n; text → the draft's documents.i18n.<lang>.body (seeds `body@<lang>`; publishChapter publishes it).
        await db.update(schema.chapters).set({ i18n: this.metaI18n(s.i18n, ["title"]) }).where(eq(schema.chapters.id, ch.id));
        await this.mergeI18n(ch.currentDraftId!, Object.fromEntries(Object.entries(s.i18n).flatMap(([l, v]) => (v?.text ? [[l, { body: this.textIn(v.text, l) }]] : []))));
      }
    }
    for (const n of spec.notes ?? []) {
      const chapterId = n.chapter != null ? chapters[n.chapter]?.id ?? null : null;
      await createNote(actor, storyId, { chapterId, title: n.title });
      const note = (await db.select().from(schema.documents).where(eq(schema.documents.worldId, this.worldId))).find(
        (d) => d.kind === "note" && (d.meta as any)?.storyId === storyId && d.title === n.title,
      );
      if (note) await db.update(schema.documents).set({ content: this.text(n.text) }).where(eq(schema.documents.id, note.id));
      if (note && n.i18n)
        await this.mergeI18n(
          note.id,
          Object.fromEntries(Object.entries(n.i18n).flatMap(([l, v]) => (v ? [[l, { ...(v.title ? { title: v.title } : {}), ...(v.text ? { body: this.textIn(v.text, l) } : {}) }]] : []))),
        );
    }
    const story = (await db.query.stories.findFirst({ where: eq(schema.stories.id, storyId) }))!;
    const fresh = await rows();
    for (const [i, ch] of fresh.entries()) if (spec.chapters[i]?.publish !== false) await publishChapter(this.worldId, story, ch);
    await this.stableStorySlug(storyId, spec.title);
    this.register(spec.key, storyId, spec.title, "story");
    return storyId;
  }

  /** Run something after all documents exist (e.g. an interactive story that links many cards). */
  later(fn: () => Promise<void>) {
    this.deferred.push(fn);
  }

  // ── Interactive (branching) story ──
  /**
   * A published interactive story. Scenes use the normal text markup plus:
   *   {{Variable name}} / {{Card title.Property}} tokens, and conditional paragraphs:
   *   "!if trust >= 5: text"  ·  "!if has astrolabe: text"  ·  "!if !visited shelf: text"
   * Bound variables / setProp effects create the card property if the card doesn't have it yet.
   * Runs after the wiki is published (the story snapshots published cards).
   */
  interactiveStory(spec: IStorySpec) {
    if (this.keys.has(spec.key) || this.storyKeys.has(spec.key)) throw new Error(`[samples] duplicate key "${spec.key}"`);
    this.storyKeys.add(spec.key);
    this.afterPublish.push(() => this.buildInteractive(spec));
  }
  private storyKeys = new Set<string>();

  private async ensureProp(cardKey: string, name: string, kind: "number" | "text" | "select" | "card" | "boolean", value: unknown, options?: string[]) {
    const id = this.id(cardKey);
    const row = (await db.query.documents.findFirst({ where: eq(schema.documents.id, id), columns: { properties: true } }))!;
    const props = (row.properties ?? []) as PropertyEntry[];
    const hit = props.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (hit) {
      if (hit.kind === "select" && options?.length) {
        const merged = [...new Set([...(hit.options ?? []), ...options])];
        if (merged.length !== (hit.options ?? []).length) {
          hit.options = merged;
          await db.update(schema.documents).set({ properties: props }).where(eq(schema.documents.id, id));
          this.touched.add(id);
        }
      }
      return hit.id;
    }
    const entry = { id: newId(), name, kind, icon: kind === "number" ? "gauge" : "tag", value: (value ?? null) as PropertyEntry["value"], fromType: false, ...(options ? { options } : {}) } as PropertyEntry;
    await db.update(schema.documents).set({ properties: [...props, entry] }).where(eq(schema.documents.id, id));
    this.touched.add(id);
    return entry.id;
  }

  private touched = new Set<string>();
  private afterPublish: Array<() => Promise<void>> = [];

  private async buildInteractive(spec: IStorySpec) {
    let n = 0;
    const uid = (p: string) => `${p}${++n}`;
    const sceneId = (k: string) => {
      if (!spec.scenes.some((s) => s.key === k)) throw new Error(`[samples] story "${spec.title}": unknown scene "${k}"`);
      return `s_${k}`;
    };
    const vars = spec.variables ?? [];
    const varId = (k: string) => {
      const v = vars.find((x) => x.key === k || x.name === k || Object.values(x.i18n ?? {}).some((t) => t?.name === k));
      if (!v) throw new Error(`[samples] story "${spec.title}": unknown variable "${k}"`);
      return `v_${v.key}`;
    };

    // Card properties the story reads or writes.
    const propIds = new Map<string, string>();
    const propId = async (card: string, prop: string, kind: "number" | "text" | "select" | "card" | "boolean", value?: unknown, options?: string[]) => {
      const k = `${card}.${prop}`;
      if (!propIds.has(k)) propIds.set(k, await this.ensureProp(card, prop, kind, value, options));
      return propIds.get(k)!;
    };
    const kindOf = (v: unknown) => (typeof v === "number" ? "number" : typeof v === "boolean" ? "boolean" : "text");
    // Pre-scan setProp effects so select options include every value the story may set.
    const setValues = new Map<string, Set<string>>();
    const scanEffects = (effs?: IEffect[]) => {
      for (const e of effs ?? []) if ("setProp" in e && typeof e.setProp[2] === "string" && !this.has(e.setProp[2])) {
        const k = `${e.setProp[0]}.${e.setProp[1]}`;
        if (!setValues.has(k)) setValues.set(k, new Set());
        setValues.get(k)!.add(e.setProp[2]);
      }
    };
    for (const s of spec.scenes) scanEffects(s.onEnter);
    for (const c of spec.choices) {
      scanEffects(c.effects);
      scanEffects(c.check?.failEffects);
    }

    const effects = async (list?: IEffect[]): Promise<Effect[]> => {
      const out: Effect[] = [];
      for (const e of list ?? []) {
        const id = uid("e");
        if ("add" in e) out.push({ id, type: "add", varId: varId(e.add[0]), amount: e.add[1] });
        else if ("set" in e) out.push({ id, type: "set", varId: varId(e.set[0]), value: e.set[1] });
        else if ("reveal" in e) out.push({ id, type: "reveal", cardId: this.id(e.reveal) });
        else if ("give" in e) out.push({ id, type: "give", cardId: this.id(e.give) });
        else if ("take" in e) out.push({ id, type: "take", cardId: this.id(e.take) });
        else {
          const [card, prop, value] = e.setProp;
          const isRef = typeof value === "string" && this.has(value);
          const k = `${card}.${prop}`;
          const pid = await propId(card, prop, isRef ? "card" : setValues.has(k) ? "select" : kindOf(value), null, setValues.has(k) ? [...setValues.get(k)!] : undefined);
          out.push({ id, type: "setProp", cardId: this.id(card), propId: pid, value: isRef ? this.id(value as string) : value });
        }
      }
      return out;
    };

    const cond = async (c: ICond): Promise<ConditionGroup["items"][number]> => {
      if ("all" in c) return { mode: "all", items: await Promise.all(c.all.map(cond)) };
      if ("any" in c) return { mode: "any", items: await Promise.all(c.any.map(cond)) };
      const id = uid("k");
      if ("var" in c) return { id, ref: { kind: "var", varId: varId(c.var) }, op: c.op ?? "gte", value: c.value ?? null };
      if ("item" in c) return { id, ref: { kind: "item", cardId: this.id(c.item) }, op: c.not ? "not" : "is" };
      if ("visited" in c) return { id, ref: { kind: "visited", sceneId: sceneId(c.visited) }, op: c.not ? "not" : "is" };
      if ("revealed" in c) return { id, ref: { kind: "revealed", cardId: this.id(c.revealed) }, op: c.not ? "not" : "is" };
      const [card, prop] = c.prop;
      return { id, ref: { kind: "prop", cardId: this.id(card), propId: await propId(card, prop, kindOf(c.value)) }, op: c.op ?? "eq", value: c.value ?? null };
    };
    const group = async (w?: ICond | ICond[]): Promise<ConditionGroup | null> => {
      if (!w) return null;
      const list = Array.isArray(w) ? w : [w];
      return { mode: "all", items: await Promise.all(list.map(cond)) };
    };

    // Story + chapters.
    const actor = this.base;
    const storyId = await createStory(actor, { ownerId: this.userId }, { title: spec.title, subtitle: spec.subtitle, author: spec.author, cover: (await this.storyCover(spec.key, spec.cover)) as any, format: "interactive" });
    const [first] = await db.select().from(schema.chapters).where(eq(schema.chapters.storyId, storyId));
    await db.update(schema.chapters).set({ title: spec.chapters[0] ?? "Chapter 1" }).where(eq(schema.chapters.id, first.id));
    const chapterIds = [first.id];
    for (const title of spec.chapters.slice(1)) chapterIds.push(await createChapter(actor, storyId, { title, noDraft: true }));
    // Translations of the story (stories.i18n) and of the chapter titles, by position (chapters.i18n).
    if (spec.i18n) {
      await db.update(schema.stories).set({ i18n: this.metaI18n(spec.i18n, ["title", "subtitle", "description"]) }).where(eq(schema.stories.id, storyId));
      for (const [i, cid] of chapterIds.entries()) {
        const titles = this.metaI18n(Object.fromEntries(Object.entries(spec.i18n).map(([l, v]) => [l, { title: v?.chapters?.[i] }])), ["title"]);
        if (Object.keys(titles).length) await db.update(schema.chapters).set({ i18n: titles }).where(eq(schema.chapters.id, cid));
      }
    }

    // Variables (bound ones read a card property).
    const variables: Record<string, StoryVariable> = {};
    for (const [i, v] of vars.entries()) {
      const kind: VarKind = v.kind ?? (typeof v.initial === "number" ? "number" : typeof v.initial === "boolean" ? "boolean" : "text");
      const bind = v.bind ? { cardId: this.id(v.bind.card), propId: await propId(v.bind.card, v.bind.prop, kind === "number" ? "number" : "text", v.initial ?? null) } : null;
      variables[`v_${v.key}`] = {
        id: `v_${v.key}`,
        name: v.name,
        kind,
        initial: v.initial ?? (kind === "number" ? 0 : kind === "boolean" ? false : ""),
        min: v.min ?? null,
        max: v.max ?? null,
        options: v.options,
        visible: v.visible ?? kind === "number",
        group: v.group ?? "Stats",
        display: v.display ?? (kind === "number" && v.max != null ? "bar" : "value"),
        description: v.description ?? "",
        cardId: v.card ? this.id(v.card) : (bind?.cardId ?? null),
        bind,
        sort: i + 1,
        ...this.elementI18nObj(v.i18n),
      };
    }

    // Scene text: markup + "!if …:" conditional paragraphs.
    const OPS: Record<string, Op> = { ">=": "gte", "<=": "lte", ">": "gt", "<": "lt", "==": "eq", "!=": "ne" };
    // `lang`: a translation — [[key]] mentions use the card's translated title.
    const sceneText = async (md: string, lang?: string) => {
      const markup = (x: string) => (lang ? this.textIn(x, lang) : rich(x, this.resolve));
      const content: Node[] = [];
      for (const chunk of md.trim().split(/\n\s*\n/)) {
        const s = chunk.trim();
        const m = s.match(/^!if\s+(.+?):\s*([\s\S]*)$/);
        if (!m) {
          content.push(...((markup(s).content as Node[]) ?? []));
          continue;
        }
        const [, test, body] = m;
        let c: ICond;
        const has = test.match(/^(!?)has\s+(\S+)$/);
        const visited = test.match(/^(!?)visited\s+(\S+)$/);
        const cmp = test.match(/^(.+?)\s*(>=|<=|==|!=|>|<)\s*(.+)$/);
        if (has) c = { item: has[2], not: has[1] === "!" };
        else if (visited) c = { visited: visited[2], not: visited[1] === "!" };
        else if (cmp) {
          const raw = cmp[3].trim().replace(/^"(.*)"$/, "$1");
          const value: Value = raw === "true" ? true : raw === "false" ? false : Number.isFinite(Number(raw)) ? Number(raw) : raw;
          c = { var: cmp[1].trim(), op: OPS[cmp[2]], value };
        } else throw new Error(`[samples] story "${spec.title}": can't read condition "${test}"`);
        content.push({ type: "storyCondition", attrs: { cond: await group(c) }, content: markup(body).content as Node[] });
      }
      return { type: "doc", content };
    };

    // Layout: breadth-first columns from the start scene.
    const start = spec.start ?? spec.scenes[0].key;
    const depth = new Map<string, number>([[start, 0]]);
    const queue = [start];
    while (queue.length) {
      const k = queue.shift()!;
      for (const c of spec.choices.filter((x) => x.from === k)) {
        for (const t of [c.to, c.check?.fail].filter(Boolean) as string[]) {
          if (!depth.has(t)) {
            depth.set(t, depth.get(k)! + 1);
            queue.push(t);
          }
        }
      }
    }
    const rows = new Map<number, number>();

    const scenes: Record<string, StoryScene> = {};
    const texts: Record<string, Node> = {};
    /** Translated scene texts: lang → scene id → doc (written as `scene:<id>@<lang>`). */
    const textsI18n: Record<string, Record<string, Node>> = {};
    for (const s of spec.scenes) {
      const d = depth.get(s.key) ?? (Math.max(0, ...depth.values()) + 1);
      const r = rows.get(d) ?? 0;
      rows.set(d, r + 1);
      scenes[sceneId(s.key)] = {
        id: sceneId(s.key),
        chapterId: chapterIds[s.chapter ?? 0] ?? chapterIds[0],
        title: s.title,
        x: s.at?.[0] ?? d * 340,
        y: s.at?.[1] ?? r * 200,
        ending: s.ending ?? null,
        onEnter: await effects(s.onEnter),
        note: s.note,
        ...this.elementI18nObj(s.i18n && Object.fromEntries(Object.entries(s.i18n).map(([l, v]) => [l, { title: v?.title, endingTitle: s.ending ? v?.endingTitle : undefined }]))),
      };
      texts[sceneId(s.key)] = await sceneText(s.text);
      for (const [l, v] of Object.entries(s.i18n ?? {})) if (v?.text) (textsI18n[l] ??= {})[sceneId(s.key)] = await sceneText(v.text, l);
    }

    const choices: Record<string, StoryChoice> = {};
    for (const [i, c] of spec.choices.entries()) {
      const id = c.key ? `c_${c.key}` : `c${i + 1}`;
      const kind: ChoiceKind = c.kind ?? (c.check ? "check" : c.input ? "input" : "choice");
      choices[id] = {
        id,
        sceneId: sceneId(c.from),
        sort: i + 1,
        kind,
        label: c.label,
        target: c.to ? sceneId(c.to) : null,
        conditions: await group(c.when),
        showWhenLocked: c.lockedHint ? true : undefined,
        lockedHint: c.lockedHint,
        effects: await effects(c.effects),
        once: c.once,
        check: c.check ? { varId: c.check.var ? varId(c.check.var) : null, formula: c.check.formula ?? "d20", dc: c.check.dc, failTarget: sceneId(c.check.fail), failEffects: await effects(c.check.failEffects) } : null,
        input: c.input ? { varId: varId(c.input.var), placeholder: c.input.placeholder, maxLength: c.input.maxLength ?? 40 } : null,
        ...this.elementI18nObj(c.i18n),
      };
    }
    for (const s of spec.scenes) if (s.timer) scenes[sceneId(s.key)].timer = { seconds: s.timer.seconds, choiceId: `c_${s.timer.choice}` };

    const settings: FlowSettings = { startSceneId: sceneId(start), allowRewind: true, showOdds: true, autoReveal: true, choiceStats: false, ...(spec.settings ?? {}) };
    const story = (await db.query.stories.findFirst({ where: eq(schema.stories.id, storyId) }))!;
    const ydoc = buildFlowYDoc({ scenes, choices, variables, texts: texts as any, textsI18n: textsI18n as any, settings }, `${spec.title} · story flow`);
    await db
      .update(schema.documents)
      .set({ yState: Y.encodeStateAsUpdate(ydoc), content: ydoc.getMap("data").toJSON() })
      .where(eq(schema.documents.id, story.flowDocId!));

    // Cards that gained story properties must be re-published before the story snapshots them.
    for (const id of this.touched) await publishDocument(this.worldId, id);
    this.touched.clear();
    await publishFlow(this.worldId, story, null, ensurePublicSlug);
    await this.stableStorySlug(storyId, spec.title);
    this.register(spec.key, storyId, spec.title, "story");
  }

  /** One line per world: photos by provider, avatars, what fell back to generated art, unmatched query keys. */
  private reportImagery() {
    const st = takeImageryStats();
    const photos = Object.entries(st.photos).map(([p, n]) => `${n} ${p}`).join(" + ") || "0";
    console.log(`  imagery: ${photos} photos, ${st.avatars} avatars, ${st.network} downloads${st.fallbacks.length ? ` · generated art kept for: ${st.fallbacks.join(", ")}` : ""}`);
    const im = this.imagery;
    if (!im) return;
    const unused = [
      ...Object.keys(im.cards ?? {}).filter((k) => !this.usedImageryKeys.has(`card:${k}`)).map((k) => `cards.${k}`),
      ...Object.keys(im.media ?? {}).filter((k) => !this.usedImageryKeys.has(`media:${k}`)).map((k) => `media["${k}"]`),
      ...Object.keys(im.canvas ?? {}).filter((k) => !this.usedImageryKeys.has(`canvas:${k}`)).map((k) => `canvas["${k}"]`),
      ...Object.keys(im.stories ?? {}).filter((k) => !this.usedImageryKeys.has(`story:${k}`)).map((k) => `stories.${k}`),
    ];
    if (unused.length) console.warn(`  imagery-queries: unmatched keys ${unused.join(", ")}`);
  }

  // ── wrap up ──
  async finish(opts: { wiki?: Partial<WikiSettings> & { featured?: string[]; banner?: boolean } } = {}) {
    for (const fn of this.deferred) await fn();
    this.deferred = [];
    const docs = await db.select().from(schema.documents).where(eq(schema.documents.worldId, this.worldId));
    for (const d of docs) await recomputeLinks({ id: d.id, worldId: this.worldId, kind: d.kind, content: d.content, contentText: "", properties: d.properties });
    let published = 0;
    if (opts.wiki) {
      const { featured, banner, ...rest } = opts.wiki;
      // A colour preset id (see COLOR_PRESETS in app/features/wiki/theme.ts) sets the site's colours too.
      if (rest.colorPreset && !rest.colors) {
        const p = COLOR_PRESETS.find((x) => x.id === rest.colorPreset);
        if (!p) throw new Error(`[samples] no wiki colour preset "${rest.colorPreset}"`);
        rest.colors = { background: p.background, text: p.text, accent: p.accent };
      }
      const w = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, this.worldId) });
      const bannerImg = banner && this.imagery ? await samplePhoto(this.imagery.banner, { variant: "banner", orientation: "landscape", used: this.usedPhotos }) : null;
      if (banner && this.imagery && !bannerImg) noteFallback("wiki banner");
      const bannerUrl = bannerImg
        ? await this.saveImage("wiki-banner", bannerImg, ["banner"])
        : banner
          ? await this.saveSvg("wiki-banner", bannerSvg(w!.name, this.palette), ["banner"])
          : undefined;
      await db
        .update(schema.worlds)
        .set({
          wiki: {
            visibility: "unlisted",
            layout: "default",
            autoPublish: true,
            ...rest,
            ...(bannerUrl ? { bannerUrl } : {}),
            featuredIds: (featured ?? []).map((k) => this.id(k)),
          } as WikiSettings,
        })
        .where(eq(schema.worlds.id, this.worldId));
      published = await publishWorld(this.worldId);
    }
    for (const fn of this.afterPublish) await fn();
    this.afterPublish = [];
    this.reportImagery();
    return { documents: docs.length, published };
  }
}

/** Shown after each sample world's name so its genre is obvious in the world list, e.g. "Maplewood High (School Romance)". */
export const SAMPLE_LABELS: Record<string, string> = {
  blank: "Blank Starter",
  fantasy: "Fantasy",
  school: "School Romance",
  contemporary: "Slice of Life",
  scifi: "Sci-Fi",
  mystery: "Crime Mystery",
  horror: "Horror",
  ttrpg: "Tabletop RPG",
  historical: "Historical",
};

export const sampleWorldName = (kit: string, name: string) => (SAMPLE_LABELS[kit] ? `${name} (${SAMPLE_LABELS[kit]})` : name);

export const EARTH = {
  id: "earth",
  name: "Earth",
  hoursPerDay: 24,
  months: [
    ["January", 31],
    ["February", 28],
    ["March", 31],
    ["April", 30],
    ["May", 31],
    ["June", 30],
    ["July", 31],
    ["August", 31],
    ["September", 30],
    ["October", 31],
    ["November", 30],
    ["December", 31],
  ].map(([name, days]) => ({ name, days })),
  suffixBefore: "BC",
  suffixAfter: "AD",
  mode: "linear",
  eras: [],
};

// ─── Interactive story spec ─────────────────────────────────────────────────

export interface IStoryVar {
  key: string;
  /** Shown to readers and used in text as {{name}}. */
  name: string;
  kind?: VarKind;
  initial?: Value;
  min?: number;
  max?: number;
  options?: string[];
  visible?: boolean;
  group?: string;
  display?: "value" | "bar" | "hearts";
  description?: string;
  /** Card the value is about (portrait in the character sheet). */
  card?: string;
  /** Start from a card property (created on the card if missing, with `initial` as its value). */
  bind?: { card: string; prop: string };
  /** Translations: name (also usable as a {{token}} and in "!if" conditions), description, sheet section. */
  i18n?: LangMap<{ name?: string; description?: string; group?: string }>;
}

export type ICond =
  | { var: string; op?: Op; value?: Value }
  | { item: string; not?: boolean }
  | { visited: string; not?: boolean }
  | { revealed: string; not?: boolean }
  | { prop: [card: string, prop: string]; op?: Op; value?: Value }
  | { all: ICond[] }
  | { any: ICond[] };

export type IEffect =
  | { add: [variable: string, amount: number] }
  | { set: [variable: string, value: Value] }
  /** Reader's copy of a card property; a value that is a card key becomes a card reference. */
  | { setProp: [card: string, prop: string, value: Value] }
  | { reveal: string }
  | { give: string }
  | { take: string };

export interface IScene {
  key: string;
  /** Index into `chapters` (default 0). */
  chapter?: number;
  title: string;
  text: string;
  ending?: { kind: EndingKind; title: string };
  onEnter?: IEffect[];
  at?: [number, number];
  /** Author-only note. */
  note?: string;
  /** Timed decision: after `seconds`, take the choice with this `key`. */
  timer?: { seconds: number; choice: string };
  /** Translations: title, text (same markup incl. "!if …:" paragraphs), ending title. */
  i18n?: LangMap<{ title?: string; text?: string; endingTitle?: string }>;
}

export interface IChoice {
  /** Optional id (needed for timers). */
  key?: string;
  from: string;
  label: string;
  to?: string | null;
  kind?: ChoiceKind;
  when?: ICond | ICond[];
  /** Show greyed out with this hint when `when` fails (otherwise hidden). */
  lockedHint?: string;
  effects?: IEffect[];
  once?: boolean;
  /** Stat check: `to` on success, `fail` on failure. */
  check?: { var?: string; formula?: CheckFormula; dc: number; fail: string; failEffects?: IEffect[] };
  input?: { var: string; placeholder?: string; maxLength?: number };
  /** Translations: label, locked hint, reader-input placeholder. */
  i18n?: LangMap<{ label?: string; lockedHint?: string; placeholder?: string }>;
}

export interface IStorySpec {
  key: string;
  title: string;
  subtitle?: string;
  author?: string;
  cover?: Record<string, unknown>;
  chapters: string[];
  /** Translations: story title / subtitle / description and chapter titles (by position, like `chapters`). */
  i18n?: LangMap<{ title?: string; subtitle?: string; description?: string; chapters?: string[] }>;
  variables?: IStoryVar[];
  scenes: IScene[];
  choices: IChoice[];
  start?: string;
  settings?: Partial<FlowSettings>;
}

export interface SampleDef {
  kit: string;
  name: string;
  build: (userId: string) => Promise<{ worldId: string; documents: number; published: number }>;
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════════
// ─── Tools (sample tool documents & tool blocks) ── owned by the tools-samples pass ─────────────────
//
// Every sample world installs every tool and uses each one at least once:
//
//   await w.installTools("all");                   // every built-in tool + the sample extension (idempotent)
//   await w.toolDoc({ key, title, tool, content }) // any tool with a doc kind → right kind, toolId and default shape
//   typed helpers (they all call toolDoc):
//     w.table · w.dictionary · w.embed (svg / wav / pdf / url) ·
//     w.soundscape · w.tradeNetwork ·
//     w.conversation · w.worldGraph · w.clocks (the "Progress Clocks" Extensions / sandbox tool)
//   w.appendBlocks("cardKey", [{ title, tool: "radar-chart", data: radarData(...) }, …])
//                                                  // add blocks (tool blocks, text…) to a card created earlier
//   w.toolsTour("guide")                           // "Tools in this world" block on the welcome card: links every
//                                                  // tool to where it is used (derived from the world's documents)
//                                                  // and fails the seed if an installed tool is unused.
// Card-block data helpers: radarData().
// Procedural media (WAV / PDF) and the extension's code live in ./tools-media.ts.
// ═══════════════════════════════════════════════════════════════════════════════════════════════════

import { and as toolsAnd, inArray as toolsInArray, isNull as toolsIsNull } from "drizzle-orm";
import type { LayerSource, PadSource } from "~/features/tools/audio/synth";
import { EXTRA_TOOLS, slugFromBuiltinId } from "~/features/tools/catalog";
import { DEFAULT_CHAT_SETTINGS, emptyChat } from "~/features/tools/chat/types";
import { ensureCatalog } from "~/features/tools/catalog.server";
import { DEFAULT_TOOLS } from "~/lib/defaults";
import { PROGRESS_CLOCKS_CODE, buildPdf, buildWav, type PdfSpec, type ToneSpec } from "./tools-media";

/** The sample extension (runtime "sandbox"), upserted by installTools(). */
export const SAMPLE_WORKSHOP_TOOL = {
  id: "wt_sample_progress_clocks",
  slug: "progress-clocks",
  name: "Progress Clocks",
  tagline: "Segmented clocks for countdowns and looming threats",
  description:
    "A small extension: segmented clocks you fill in as a project advances or a threat closes in. Click a segment to fill it; link a clock to a card. Built as one HTML file with the Throughline SDK — open it in the Extensions to see how.",
  category: "TTRPG",
  icon: "clock",
  version: "1.0.0",
};

/** Every tool a sample world installs (and must use): built-ins in catalog order, then the Extensions sample. */
export const SAMPLE_TOOL_SLUGS = [...DEFAULT_TOOLS.map((t) => t.slug), ...EXTRA_TOOLS.map((t) => t.slug), SAMPLE_WORKSHOP_TOOL.slug];

const TOOL_GROUPS: Array<[string, string[]]> = [
  ["Core", ["maps", "canvas", "timelines", "relation-trees", "world-graph", "notes"]],
  ["Story & language", ["chat", "dialogue", "conversation", "dictionary"]],
  ["Characters", ["radar-chart"]],
  ["Reference, media & simulation", ["table", "embed", "soundscapes", "trade-routes"]],
  ["Extensions", [SAMPLE_WORKSHOP_TOOL.slug]],
];

const CARD_TOOL_BLOCKS = new Set(["radar-chart"]);
const CARD_EMBED_KINDS = new Set(["map", "canvas", "timeline", "tree", "note"]);
/** Kinds whose documents carry the tool's id (core kinds don't). */
const TOOL_ID_KINDS = new Set(["dialogue", "soundscape", "tradeRoutes", "tool"]);

type ToolDocKind = Parameters<SampleWorld["doc"]>[1];
type Cell = string | number | boolean | null;
type ColType = "text" | "number" | "check" | "select" | "card";
type SceneCategory = "Nature" | "Settlements" | "Dark places" | "Community";

const WORLD_GRAPH_SETTINGS = { linkDistance: 70, charge: 120, labels: true, trees: true, placements: false };

/** Default document shape per tool (merged under the given content, shallowly). */
const TOOL_DOC_DEFAULTS: Record<string, () => Record<string, unknown>> = {
  dialogue: () => ({ nodes: { start: { id: "start", x: 0, y: 0, speaker: "", speakerCardId: null, line: "", choices: [] } }, startId: "start" }),
  conversation: () => ({ nodes: { start: { id: "start", x: 0, y: 0, speaker: "", speakerCardId: null, line: "", choices: [] } }, startId: "start" }),
  soundscapes: () => ({ scenes: {}, pads: {} }),
  "trade-routes": () => ({ markets: {}, routes: {}, goods: {}, background: null }),
  table: () => ({ columns: [{ id: "c-name", name: "Name", type: "text" }, { id: "c-notes", name: "Notes", type: "text" }], rows: [] }),
  embed: () => ({ url: "", mime: null, caption: "" }),
  dictionary: () => ({ language: { name: "", notes: "" }, entries: [], script: { name: "Script", map: [] } }),
  chat: () => emptyChat(),
  "world-graph": () => ({ filters: { hiddenTypes: [], hideIsolated: false }, settings: { ...WORLD_GRAPH_SETTINGS } }),
};

const DICT_POS = ["noun", "verb", "adjective", "adverb", "pronoun", "particle", "affix", "numeral", "conjunction", "interjection", "phrase"];
const SOUND_PAD_COLORS = ["#a78bfa", "#f472b6", "#fb923c", "#facc15", "#4ade80", "#22d3ee", "#60a5fa", "#e879f9", "#f87171", "#94a3b8"];

const stripUndefined = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

// ── card-block data ──

export const radarData = (color: string, axes: Array<[string, number]>, max = 10) => ({ max, color, axes: axes.map(([label, value], i) => ({ id: `a${i}`, label, value })) });

// ── media ──

async function saveToolMedia(w: SampleWorld, name: string, ext: string, mime: string, buf: Buffer, tags: string[]) {
  const id = newId();
  const rel = storageKey(w.worldId, `${id}.${ext}`);
  await storage.put(rel, buf, mime);
  await db.insert(schema.media).values({ id, worldId: w.worldId, uploaderId: w.userId, filename: `${name}.${ext}`, mime, size: buf.length, path: rel, tags });
  return `/media/${id}`;
}

async function ensureSampleWorkshopTool(userId: string) {
  const t = SAMPLE_WORKSHOP_TOOL;
  const values = { name: t.name, tagline: t.tagline, description: t.description, category: t.category, icon: t.icon, version: t.version, runtime: "sandbox" as const, docKind: "tool" as const, code: PROGRESS_CLOCKS_CODE, status: "published" as const, creatorId: userId };
  await db
    .insert(schema.tools)
    .values({ id: t.id, slug: t.slug, providesBlock: false, defaultInstalled: false, ...values })
    .onConflictDoUpdate({ target: schema.tools.slug, set: { ...values, updatedAt: new Date() } });
}

async function toolRow(slug: string) {
  const row = await db.query.tools.findFirst({ where: eq(schema.tools.slug, slug), columns: { id: true, slug: true, docKind: true, runtime: true, name: true } });
  if (!row) throw new Error(`[samples] no tool "${slug}" in the catalog — call w.installTools() first`);
  return row;
}

// ── specs ──

export interface ToolDocSpec {
  key: string;
  title: string;
  /** Tool slug (built-in or Extensions). */
  tool: string;
  /** Document data (merged shallowly over the tool's default shape). */
  content?: Record<string, unknown>;
  folder?: string;
}

export interface DictEntrySpec {
  word: string;
  ipa?: string;
  pos: string;
  /** "gloss" or [gloss, example, translation] */
  senses: Array<string | [string, string?, string?]>;
  etym?: string;
  /** Word this one derives from (must be in the same dictionary). */
  from?: string;
  card?: string;
  tags?: string[];
}

/** A chat member: a card key (linked to that card) or a plain name, optionally with a handle / role / colour. */
export type ChatMemberSpec =
  | string
  | { card?: string; name?: string; handle?: string; role?: string; color?: string; guest?: boolean; verified?: boolean; bot?: boolean; status?: "online" | "idle" | "dnd" | "offline"; statusText?: string; bio?: string; followers?: number; following?: number };

export interface ChatMsgExtras {
  /** Id other messages can point at (reply / parent); default m<n>. */
  id?: string;
  time?: string;
  /** Id of the message this one replies to. */
  reply?: string;
  /** Feed: id of the post this is a comment on. */
  parent?: string;
  /** Server: channel id. */
  channel?: string;
  /** emoji → member refs. */
  react?: Record<string, string[]>;
  likedBy?: string[];
  likes?: number;
  status?: "sent" | "delivered" | "read";
  deleted?: boolean;
  edited?: boolean;
  /** An original SVG image attached to the message (saved as world media). */
  image?: string;
  /** Any other message fields (attach, comments, shares, views, saves, location, audio, aspect, forwarded, thread…). */
  more?: Record<string, unknown>;
}

export interface ChatSpec {
  key: string;
  title: string;
  skin?: "messenger" | "server" | "feed";
  /** Group / server / feed-app name shown in the header. */
  name: string;
  /** First member is the phone owner unless `pov` names another. */
  members: ChatMemberSpec[];
  /** Member ref (card key or name) whose phone this is. */
  pov?: string;
  theme?: "dark" | "light";
  accent?: string;
  /** Server skin: [id, name, topic?]. */
  channels?: Array<[id: string, name: string, topic?: string]>;
  /** In order. `who` = member ref, or "day" (divider) / "system" (system line). */
  messages: Array<[who: string, text: string, extras?: ChatMsgExtras]>;
  folder?: string;
}

export interface ToolsTourOptions {
  title?: string;
  intro?: string;
  /** Per-tool note shown after the links (defaults to the tool's tagline). */
  notes?: Record<string, string>;
  /**
   * Translations of the tour block per language: block title, intro and per-tool notes (tool names, group headings
   * and document links stay as they are — links are ids and show each document's translated title).
   */
  i18n?: LangMap<{ title?: string; intro?: string; notes?: Record<string, string>; more?: string; blockOn?: string }>;
}

export interface SampleWorld {
  installTools(which?: "all" | string[]): Promise<void>;
  toolDoc(spec: ToolDocSpec): Promise<string>;
  table(spec: { key: string; title: string; columns: Array<[name: string, type?: ColType, options?: string[]]>; rows: Cell[][]; folder?: string }): Promise<string>;
  dictionary(spec: { key: string; title: string; language: string; notes?: string; script?: { name: string; map: string }; entries: DictEntrySpec[]; folder?: string }): Promise<string>;
  embed(spec: { key: string; title: string; caption?: string; url?: string; svg?: string; wav?: ToneSpec; pdf?: PdfSpec; folder?: string }): Promise<string>;
  soundscape(spec: { key: string; title: string; scenes: Array<{ name: string; category: SceneCategory; layers: Array<[LayerSource, number]> }>; pads?: Array<[label: string, source: PadSource, color?: string]>; folder?: string }): Promise<string>;
  tradeNetwork(spec: {
    key: string;
    title: string;
    goods: Array<{ id: string; name: string; icon: string; price: number; color: string; seasons?: [number, number, number, number] }>;
    markets: Array<{ id: string; name: string; at: [number, number]; card?: string; supply?: Record<string, number>; demand?: Record<string, number>; stock?: Record<string, number> }>;
    /** [from market id, to market id, days, risk 0–1, capacity per good per day] */
    routes: Array<[string, string, number, number, number?]>;
    folder?: string;
  }): Promise<string>;
  conversation(spec: { key: string; title: string; lines: Array<[speaker: string, line: string]>; folder?: string }): Promise<string>;
  chat(spec: ChatSpec): Promise<string>;
  worldGraph(spec: { key: string; title: string; hideTypes?: string[]; hideDocs?: boolean; hideIsolated?: boolean; placements?: boolean; folder?: string }): Promise<string>;
  clocks(spec: { key: string; title: string; clocks: Array<{ name: string; segments: number; filled?: number; color?: string; card?: string; note?: string }>; folder?: string }): Promise<string>;
  appendBlocks(cardKey: string, blocks: BlockSpec[]): void;
  toolsTour(cardKey: string, opts?: ToolsTourOptions): void;
}

SampleWorld.prototype.installTools = async function (this: SampleWorld, which: "all" | string[] = "all") {
  await ensureCatalog();
  await ensureSampleWorkshopTool(this.userId);
  const slugs = which === "all" ? SAMPLE_TOOL_SLUGS : which;
  const rows = await db.select({ id: schema.tools.id, slug: schema.tools.slug }).from(schema.tools).where(toolsInArray(schema.tools.slug, slugs));
  const missing = slugs.filter((s) => !rows.some((r) => r.slug === s));
  if (missing.length) throw new Error(`[samples] installTools: no tool(s) ${missing.join(", ")}`);
  for (const r of rows) await db.insert(schema.worldTools).values({ worldId: this.worldId, toolId: r.id }).onConflictDoNothing();
};

SampleWorld.prototype.toolDoc = async function (this: SampleWorld, spec: ToolDocSpec) {
  const t = await toolRow(spec.tool);
  if (!t.docKind) throw new Error(`[samples] tool "${spec.tool}" has no document kind (it only provides a card block)`);
  const defaults = t.runtime === "sandbox" ? { data: {} } : (TOOL_DOC_DEFAULTS[spec.tool]?.() ?? {});
  const content = { ...defaults, ...(spec.content ?? {}) };
  const builtinWithId = t.runtime === "builtin" && TOOL_ID_KINDS.has(t.docKind);
  const id = await this.doc(spec.key, t.docKind as ToolDocKind, spec.title, content, { folder: spec.folder, toolSlug: builtinWithId ? spec.tool : undefined });
  if (t.runtime === "sandbox") await db.update(schema.documents).set({ toolId: t.id }).where(eq(schema.documents.id, id));
  return id;
};

SampleWorld.prototype.table = async function (this: SampleWorld, spec) {
  const columns = spec.columns.map(([name, type = "text", options], i) => ({ id: `c${i + 1}`, name, type, ...(type === "select" ? { options: options ?? [] } : {}) }));
  const cell = (c: (typeof columns)[number], v: Cell | undefined, row: number) => {
    const fail = () => new Error(`[samples] table "${spec.title}" row ${row + 1}: bad ${c.type} value for "${c.name}": ${JSON.stringify(v)}`);
    if (v === undefined || v === null || v === "") return undefined;
    switch (c.type) {
      case "number":
        if (typeof v !== "number") throw fail();
        return v;
      case "check":
        if (typeof v !== "boolean") throw fail();
        return v;
      case "card":
        if (typeof v !== "string" || !v.startsWith("@")) throw fail();
        return this.id(v.slice(1));
      case "select":
        if (!(c as { options?: string[] }).options!.includes(String(v))) throw fail();
        return String(v);
      default:
        return String(v);
    }
  };
  const rows = spec.rows.map((r, i) => {
    if (r.length > columns.length) throw new Error(`[samples] table "${spec.title}" row ${i + 1} has ${r.length} cells for ${columns.length} columns`);
    return { id: `r${i + 1}`, cells: Object.fromEntries(columns.map((c, j) => [c.id, cell(c, r[j], i)]).filter(([, v]) => v !== undefined)) };
  });
  return this.toolDoc({ key: spec.key, title: spec.title, tool: "table", content: { columns, rows }, folder: spec.folder });
};

SampleWorld.prototype.dictionary = async function (this: SampleWorld, spec) {
  const ids = new Map(spec.entries.map((e, i) => [e.word.toLowerCase(), `w${i + 1}`]));
  const entries = spec.entries.map((e, i) => {
    if (!DICT_POS.includes(e.pos)) throw new Error(`[samples] dictionary "${spec.title}": "${e.word}" has unknown part of speech "${e.pos}" (have: ${DICT_POS.join(", ")})`);
    if (e.from && !ids.has(e.from.toLowerCase())) throw new Error(`[samples] dictionary "${spec.title}": "${e.word}" derives from unknown word "${e.from}"`);
    return stripUndefined({
      id: `w${i + 1}`,
      word: e.word,
      pronunciation: e.ipa ?? "",
      pos: e.pos,
      senses: e.senses.map((s, j) => {
        const [gloss, example = "", translation = ""] = typeof s === "string" ? [s] : s;
        return { id: `w${i + 1}s${j + 1}`, gloss, example, translation };
      }),
      etymology: e.etym ?? "",
      derivedFrom: e.from ? ids.get(e.from.toLowerCase())! : null,
      cardId: e.card ? this.id(e.card) : null,
      tags: e.tags,
    });
  });
  const script = spec.script
    ? {
        name: spec.script.name,
        map: spec.script.map
          .split(/\s+/)
          .filter(Boolean)
          .map((pair, i) => {
            const [from, to] = pair.split("=");
            if (!from || !to) throw new Error(`[samples] dictionary "${spec.title}": bad script pair "${pair}" (use from=to)`);
            return { id: `m${i + 1}`, from, to };
          }),
      }
    : { name: "Script", map: [] };
  return this.toolDoc({ key: spec.key, title: spec.title, tool: "dictionary", content: { language: { name: spec.language, notes: spec.notes ?? "" }, entries, script }, folder: spec.folder });
};

SampleWorld.prototype.embed = async function (this: SampleWorld, spec) {
  const slug = slugify(spec.title) || "embed";
  let url = spec.url ?? "";
  let mime: string | null = null;
  if (spec.svg) [url, mime] = [await this.saveSvg(slug, spec.svg, ["embed"]), "image/svg+xml"];
  else if (spec.wav) [url, mime] = [await saveToolMedia(this, slug, "wav", "audio/wav", buildWav(spec.wav), ["embed", "audio"]), "audio/wav"];
  else if (spec.pdf) [url, mime] = [await saveToolMedia(this, slug, "pdf", "application/pdf", buildPdf(spec.pdf), ["embed", "handout"]), "application/pdf"];
  if (!/^(https:\/\/|\/media\/)/.test(url)) throw new Error(`[samples] embed "${spec.title}" needs svg, wav, pdf or an https:// url`);
  return this.toolDoc({ key: spec.key, title: spec.title, tool: "embed", content: { url, mime, caption: spec.caption ?? "" }, folder: spec.folder });
};

SampleWorld.prototype.soundscape = async function (this: SampleWorld, spec) {
  const scenes = Object.fromEntries(
    spec.scenes.map((s, i) => [`sc${i + 1}`, { id: `sc${i + 1}`, name: s.name, category: s.category, sort: i, layers: s.layers.map(([source, volume], j) => ({ id: `l${j}`, source, volume })) }]),
  );
  const pads = Object.fromEntries((spec.pads ?? []).map(([label, source, color], i) => [`pd${i + 1}`, { id: `pd${i + 1}`, label, source, color: color ?? SOUND_PAD_COLORS[i % SOUND_PAD_COLORS.length], sort: i }]));
  return this.toolDoc({ key: spec.key, title: spec.title, tool: "soundscapes", content: { scenes, pads }, folder: spec.folder });
};

SampleWorld.prototype.tradeNetwork = async function (this: SampleWorld, spec) {
  const goodIds = new Set(spec.goods.map((g) => g.id));
  const marketIds = new Set(spec.markets.map((m) => m.id));
  const checkGoods = (m: string, rec?: Record<string, number>) => {
    for (const g of Object.keys(rec ?? {})) if (!goodIds.has(g)) throw new Error(`[samples] trade network "${spec.title}": market "${m}" lists unknown good "${g}"`);
    return rec ?? {};
  };
  const goods = Object.fromEntries(spec.goods.map((g) => [g.id, stripUndefined({ id: g.id, name: g.name, icon: g.icon, basePrice: g.price, color: g.color, seasonality: g.seasons })]));
  const markets = Object.fromEntries(
    spec.markets.map((m) => {
      const supply = checkGoods(m.id, m.supply);
      const demand = checkGoods(m.id, m.demand);
      const stock = { ...Object.fromEntries(spec.goods.map((g) => [g.id, supply[g.id] ? 40 : 10])), ...checkGoods(m.id, m.stock) };
      return [m.id, { id: m.id, name: m.name, x: m.at[0], y: m.at[1], cardId: m.card ? this.id(m.card) : null, stock, supply, demand }];
    }),
  );
  const routes = Object.fromEntries(
    spec.routes.map(([source, target, days, risk, capacity], i) => {
      if (!marketIds.has(source) || !marketIds.has(target)) throw new Error(`[samples] trade network "${spec.title}": route ${source} → ${target} uses an unknown market`);
      return [`rt${i + 1}`, { id: `rt${i + 1}`, source, target, days, risk, capacity: capacity ?? 5 }];
    }),
  );
  return this.toolDoc({ key: spec.key, title: spec.title, tool: "trade-routes", content: { goods, markets, routes, background: null }, folder: spec.folder });
};

SampleWorld.prototype.conversation = async function (this: SampleWorld, spec) {
  const nodes = Object.fromEntries(
    spec.lines.map(([speaker, line], i) => {
      const card = this.has(speaker) ? this.resolve(speaker) : null;
      const id = `n${i + 1}`;
      const next = i < spec.lines.length - 1 ? `n${i + 2}` : null;
      return [id, { id, x: 0, y: i * 180, speaker: card ? card.title : speaker, speakerCardId: card ? card.id : null, line, choices: next ? [{ id: `${id}c0`, text: "", targetId: next }] : [] }];
    }),
  );
  return this.toolDoc({ key: spec.key, title: spec.title, tool: "conversation", content: { nodes, startId: "n1" }, folder: spec.folder });
};

SampleWorld.prototype.chat = async function (this: SampleWorld, spec: ChatSpec) {
  const fail = (msg: string) => new Error(`[samples] chat "${spec.title}": ${msg}`);
  const members = spec.members.map((m, i) => {
    const s = typeof m === "string" ? (this.has(m) ? { card: m } : { name: m }) : m;
    const card = s.card ? this.resolve(s.card) : null;
    if (!card && !s.name) throw fail(`member ${i + 1} needs a card or a name`);
    const { card: _card, name: _name, ...extra } = s as Exclude<ChatMemberSpec, string>;
    return { ref: [s.card, s.name, card?.title].filter(Boolean) as string[], m: stripUndefined({ ...extra, id: `mb${i + 1}`, name: card?.title ?? s.name!, cardId: card?.id, sort: i + 1 }) };
  });
  const idOf = (ref: string) => {
    const hit = members.find((x) => x.ref.includes(ref));
    if (!hit) throw fail(`unknown member "${ref}" (have: ${members.map((x) => x.ref[0]).join(", ")})`);
    return hit.m.id;
  };
  const channels = (spec.channels ?? [["general", "general"]]).map(([id, name, topic], i) => stripUndefined({ id, name, topic, sort: i + 1 }));
  const ids = spec.messages.map(([, , x], i) => x?.id ?? `m${i + 1}`);
  const known = (id: string | undefined, what: string) => {
    if (id && !ids.includes(id)) throw fail(`${what} "${id}" is not a message id`);
    return id;
  };
  const messages: Array<Record<string, unknown>> = [];
  for (const [i, [who, text, x = {}]] of spec.messages.entries()) {
    const kind = who === "day" ? "day" : who === "system" ? "system" : "text";
    if (x.channel && !channels.some((c) => c.id === x.channel)) throw fail(`unknown channel "${x.channel}"`);
    const media = x.image ? { src: await this.saveSvg(`${slugify(spec.title)}-${i + 1}`, x.image, ["chat"]), mime: "image/svg+xml" } : undefined;
    messages.push(
      stripUndefined({
        ...(x.more ?? {}),
        id: ids[i],
        sort: i + 1,
        kind,
        authorId: kind === "text" ? idOf(who) : null,
        text,
        time: x.time,
        replyToId: known(x.reply, "reply"),
        parentId: known(x.parent, "parent"),
        channelId: x.channel,
        reactions: x.react ? Object.fromEntries(Object.entries(x.react).map(([e, refs]) => [e, refs.map(idOf)])) : undefined,
        likedBy: x.likedBy?.map(idOf),
        likes: x.likes,
        status: x.status,
        deleted: x.deleted,
        edited: x.edited,
        media,
      }),
    );
  }
  const settings = { ...DEFAULT_CHAT_SETTINGS, skin: spec.skin ?? "messenger", name: spec.name, povId: spec.pov ? idOf(spec.pov) : members[0]?.m.id ?? null, theme: spec.theme ?? "dark", accent: spec.accent ?? DEFAULT_CHAT_SETTINGS.accent };
  const byId = <T extends { id: unknown }>(xs: T[]) => Object.fromEntries(xs.map((x) => [String(x.id), x]));
  return this.toolDoc({ key: spec.key, title: spec.title, tool: "chat", content: { settings, members: byId(members.map((x) => x.m)), channels: byId(channels), messages: byId(messages as Array<{ id: unknown }>) }, folder: spec.folder });
};

SampleWorld.prototype.worldGraph = async function (this: SampleWorld, spec) {
  const hiddenTypes = [...(spec.hideTypes ?? []).map((name) => this.type(name).id), ...(spec.hideDocs ? ["__docs"] : [])];
  return this.toolDoc({
    key: spec.key,
    title: spec.title,
    tool: "world-graph",
    content: { filters: { hiddenTypes, hideIsolated: spec.hideIsolated ?? true }, settings: { ...WORLD_GRAPH_SETTINGS, placements: spec.placements ?? false } },
    folder: spec.folder,
  });
};

SampleWorld.prototype.clocks = async function (this: SampleWorld, spec) {
  const clocks = spec.clocks.map((c, i) => {
    if (c.segments < 2 || c.segments > 12 || (c.filled ?? 0) > c.segments) throw new Error(`[samples] clocks "${spec.title}": bad clock "${c.name}"`);
    return stripUndefined({ id: `k${i + 1}`, name: c.name, segments: c.segments, filled: c.filled ?? 0, color: c.color, note: c.note, cardId: c.card ? this.id(c.card) : undefined });
  });
  return this.toolDoc({ key: spec.key, title: spec.title, tool: SAMPLE_WORKSHOP_TOOL.slug, content: { data: { clocks } }, folder: spec.folder });
};

async function appendCardBlocks(cardId: string, make: (sortFrom: number) => Promise<Record<string, unknown>[]>) {
  const row = await db.query.documents.findFirst({ where: eq(schema.documents.id, cardId), columns: { kind: true, content: true, title: true } });
  if (row?.kind !== "card") throw new Error(`[samples] appendBlocks: ${row?.title ?? cardId} is not a card`);
  const blocks = [...(((row.content as { blocks?: Record<string, unknown>[] })?.blocks ?? []) as Record<string, unknown>[])];
  const sortFrom = Math.max(0, ...blocks.map((b) => Number(b.sort) || 0));
  blocks.push(...(await make(sortFrom)));
  await db.update(schema.documents).set({ content: { blocks } }).where(eq(schema.documents.id, cardId));
}

SampleWorld.prototype.appendBlocks = function (this: SampleWorld, cardKey: string, specs: BlockSpec[]) {
  const cardId = this.id(cardKey);
  // Deferred: runs in finish() after the card's own blocks were written (and after later documents exist).
  let made: Record<string, unknown>[] = [];
  this.later(async () => {
    await appendBlocksNow();
    // Block translations (BlockSpec.i18n) — merged into the card's documents.i18n.
    await this.blockI18n(cardId, specs, made as Array<{ id: unknown; kind?: unknown }>);
  });
  const appendBlocksNow = () =>
    appendCardBlocks(cardId, async (from) => {
      const out: Record<string, unknown>[] = [];
      made = out;
      for (const [i, b] of specs.entries()) {
        const common = { id: newId(), title: b.title, sort: from + i + 1 };
        if ("text" in b) out.push(stripUndefined({ ...common, kind: "text", doc: this.text(b.text), hidden: b.hidden, hideTitle: b.hideTitle, collapsed: b.collapsed }));
        else if ("tool" in b) {
          if (!CARD_TOOL_BLOCKS.has(b.tool)) throw new Error(`[samples] appendBlocks: "${b.tool}" doesn't provide a card block (have: ${[...CARD_TOOL_BLOCKS].join(", ")})`);
          out.push({ ...common, kind: "tool", data: { tool: b.tool, ...b.data } });
        } else if ("embed" in b) {
          const docId = this.id(b.embed);
          const target = await db.query.documents.findFirst({ where: eq(schema.documents.id, docId), columns: { kind: true } });
          if (!target || target.kind === "card") throw new Error(`[samples] appendBlocks: cards can't embed "${target?.kind ?? "missing"}" documents`);
          out.push(stripUndefined({ ...common, kind: CARD_EMBED_KINDS.has(target.kind) ? target.kind : "doc", docId, hideTitle: b.hideTitle }));
        } else {
          const src = b.media.url ?? (b.media.svg ? await this.saveSvg(b.title || "image", b.media.svg, ["media"]) : "");
          out.push({ ...common, kind: "media", data: { src, mime: "image/svg+xml", caption: b.media.caption ?? "" } });
        }
      }
      return out;
    });
};

/** Which tool a document belongs to (core kinds map to their core tool). */
function toolSlugOfDoc(d: { kind: string; toolId: string | null }, sandboxSlugs: Map<string, string>) {
  const builtin = slugFromBuiltinId(d.toolId);
  switch (d.kind) {
    case "map":
      return "maps";
    case "canvas":
      return "canvas";
    case "timeline":
      return "timelines";
    case "tree":
      return "relation-trees";
    case "graph":
      return "world-graph";
    case "note":
      return "notes";
    case "soundscape":
      return "soundscapes";
    case "tradeRoutes":
      return "trade-routes";
    case "dialogue":
      return builtin === "conversation" ? "conversation" : "dialogue";
    case "chat":
      return "chat";
    case "tool":
      return builtin ?? (d.toolId ? sandboxSlugs.get(d.toolId) ?? null : null);
    default:
      return null;
  }
}

SampleWorld.prototype.toolsTour = function (this: SampleWorld, cardKey: string, opts: ToolsTourOptions = {}) {
  const cardId = this.id(cardKey);
  this.later(async () => {
    const tools = await db.select({ id: schema.tools.id, slug: schema.tools.slug, name: schema.tools.name, tagline: schema.tools.tagline }).from(schema.tools).where(toolsInArray(schema.tools.slug, SAMPLE_TOOL_SLUGS));
    const bySlug = new Map(tools.map((t) => [t.slug, t]));
    const sandboxSlugs = new Map(tools.filter((t) => !t.id.startsWith("tool_")).map((t) => [t.id, t.slug]));
    const docs = await db
      .select({ id: schema.documents.id, kind: schema.documents.kind, title: schema.documents.title, toolId: schema.documents.toolId, meta: schema.documents.meta, content: schema.documents.content })
      .from(schema.documents)
      .where(toolsAnd(eq(schema.documents.worldId, this.worldId), toolsIsNull(schema.documents.archivedAt)))
      .orderBy(schema.documents.sort);
    const used = new Map<string, { docs: Array<{ id: string; title: string }>; cards: Array<{ id: string; title: string }> }>();
    const use = (slug: string, bucket: "docs" | "cards", d: { id: string; title: string }) => {
      if (!used.has(slug)) used.set(slug, { docs: [], cards: [] });
      const list = used.get(slug)![bucket];
      if (!list.some((x) => x.id === d.id)) list.push({ id: d.id, title: d.title });
    };
    for (const d of docs) {
      if (d.kind === "draft" || d.kind === "storyflow" || (d.kind === "note" && (d.meta as { storyId?: string })?.storyId)) continue;
      const slug = toolSlugOfDoc(d, sandboxSlugs);
      if (slug) use(slug, "docs", d);
      if (d.kind === "card")
        for (const b of ((d.content as { blocks?: Array<{ kind: string; data?: { tool?: string } }> })?.blocks ?? []))
          if (b.kind === "tool" && b.data?.tool) use(b.data.tool, "cards", d);
    }
    const missing = SAMPLE_TOOL_SLUGS.filter((s) => !used.has(s));
    if (missing.length) throw new Error(`[samples] toolsTour: installed but unused in this world: ${missing.join(", ")}`);

    const t = (text: string, bold = false): Node => (bold ? { type: "text", text, marks: [{ type: "bold" }] } : { type: "text", text });
    // Builds the tour text in one language (`tr` = that language's intro/notes/words; none = the default).
    const build = (tr?: NonNullable<ToolsTourOptions["i18n"]>[string]): Node => {
      const mentions = (xs: Array<{ id: string; title: string }>, max = 4) => {
        const out: Node[] = [];
        xs.slice(0, max).forEach((x, i) => {
          if (i) out.push(t(", "));
          out.push({ type: "mention", attrs: { id: x.id, label: x.title } });
        });
        if (xs.length > max) out.push(t(` +${xs.length - max} ${tr?.more ?? "more"}`));
        return out;
      };
      const item = (slug: string): Node => {
        const tool = bySlug.get(slug)!;
        const u = used.get(slug)!;
        const content: Node[] = [t(tool.name, true), t(" — ")];
        if (u.docs.length) content.push(...mentions(u.docs));
        const blockOn = tr?.blockOn ?? "block on";
        if (u.cards.length) content.push(t(u.docs.length ? `; ${blockOn} ` : `${blockOn} `), ...mentions(u.cards));
        content.push(t(`. ${tr?.notes?.[slug] ?? opts.notes?.[slug] ?? tool.tagline}`));
        return { type: "listItem", content: [{ type: "paragraph", content }] };
      };
      return {
        type: "doc",
        content: [
          { type: "paragraph", content: [t(tr?.intro ?? opts.intro ?? `Every tool in the catalog is installed in this world (${SAMPLE_TOOL_SLUGS.length} in all), and each one is used at least once. Follow a link to see how it fits this setting:`)] },
          ...TOOL_GROUPS.flatMap(([group, slugs]) => [
            { type: "heading", attrs: { level: 3 }, content: [t(group)] },
            { type: "bulletList", content: slugs.filter((s) => SAMPLE_TOOL_SLUGS.includes(s)).map(item) },
          ]),
        ],
      };
    };
    const doc = build();
    // Show a few tool documents inline too (cards embed any document with a "doc" block).
    const INLINE_KINDS = ["dialogue", "tradeRoutes", "soundscape"];
    const inline = INLINE_KINDS.map((k) => docs.find((d) => d.kind === k)).filter((d): d is (typeof docs)[number] => !!d);
    const tourId = newId();
    await appendCardBlocks(cardId, async (from) => [
      { id: tourId, kind: "text", title: opts.title ?? "Tools in this world", sort: from + 1, doc },
      ...inline.map((d, i) => ({ id: newId(), kind: "doc", title: d.title, sort: from + 2 + i, docId: d.id })),
    ]);
    // Translations of the tour block (merged with the card's existing block translations).
    if (opts.i18n) {
      const row = await db.query.documents.findFirst({ where: eq(schema.documents.id, cardId), columns: { i18n: true } });
      const add: DocI18n = {};
      for (const [lang, tr] of Object.entries(opts.i18n)) {
        if (!tr) continue;
        add[lang] = { blocks: { ...(row?.i18n?.[lang]?.blocks ?? {}), [tourId]: { ...(tr.title ? { title: tr.title } : {}), doc: build(tr) } } };
      }
      await this.addTranslations(cardId, add);
    }
  });
};
// ─── end of Tools section ────────────────────────────────────────────────────────────────────────────
