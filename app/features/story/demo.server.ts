// Seeds the original interactive demo story into the demo world ("The Ashen Reach").
// Idempotent: an existing copy (same title) is replaced. Safe on a live world — card properties are
// changed through applyDocPatch (the collab server), never by writing documents.content directly.
import { and, asc, eq, inArray } from "drizzle-orm";
import * as Y from "yjs";
import { createChapter, createStory, deleteStory, ensurePublicSlug } from "~/features/manuscript/manuscript.server";
import { applyDocPatch } from "~/lib/collab.server";
import { db, schema } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import { publishDocument } from "~/lib/publish.server";
import type { PropertyEntry } from "~/lib/types";
import { demoFlow } from "./demo";
import { buildFlowYDoc, publishFlow } from "./flow.server";

export const DEMO_STORY_TITLE = "The Crossing at Low Tide";

const CARD_TITLES = {
  maelis: "Maelis Vantorre",
  oren: "Oren Duskmere",
  grayharrow: "Grayharrow",
  astrolabe: "The Ember Astrolabe",
  tide: "The Tidebreakers",
  spire: "Emberfall Spire",
  council: "The Salt Council",
} as const;

const D = schema.documents;

async function ensureProp(worldId: string, docId: string, props: PropertyEntry[], def: Omit<PropertyEntry, "id">) {
  const hit = props.find((p) => p.name.toLowerCase() === def.name.toLowerCase());
  if (hit) return { id: hit.id, props };
  const entry = { ...def, id: newId() } as PropertyEntry;
  const next = [...props, entry];
  await applyDocPatch(docId, { meta: { properties: next } });
  await publishDocument(worldId, docId);
  return { id: entry.id, props: next };
}

export async function seedInteractiveDemo(opts: { worldId: string; userId: string; plan?: string }) {
  const { worldId, userId } = opts;
  const rows = await db
    .select({ id: D.id, title: D.title, properties: D.properties })
    .from(D)
    .where(and(eq(D.worldId, worldId), eq(D.kind, "card"), inArray(D.title, Object.values(CARD_TITLES))));
  const byTitle = new Map(rows.map((r) => [r.title, r]));
  const card = (k: keyof typeof CARD_TITLES) => {
    const r = byTitle.get(CARD_TITLES[k]);
    if (!r) throw new Error(`Demo card “${CARD_TITLES[k]}” not found in world ${worldId}`);
    return r;
  };
  const ids = Object.fromEntries((Object.keys(CARD_TITLES) as Array<keyof typeof CARD_TITLES>).map((k) => [k, card(k).id])) as Record<keyof typeof CARD_TITLES, string>;

  // Card-bound stat (Oren's Trust) and a place property the story changes (Grayharrow's Status / Ruler).
  const oren = card("oren");
  const trust = await ensureProp(worldId, oren.id, oren.properties ?? [], { name: "Trust", kind: "number", icon: "handshake", value: 4, fromType: false });
  const gray = card("grayharrow");
  const status = await ensureProp(worldId, gray.id, gray.properties ?? [], {
    name: "Status",
    kind: "select",
    icon: "shield",
    options: ["Guarded", "Alarm raised", "Open"],
    value: "Guarded",
    fromType: false,
  });
  const ruler = await ensureProp(worldId, gray.id, status.props, { name: "Ruler", kind: "card", icon: "crown", value: ids.council, fromType: false });

  // Replace a previous copy.
  const old = await db.select({ id: schema.stories.id }).from(schema.stories).where(and(eq(schema.stories.worldId, worldId), eq(schema.stories.title, DEMO_STORY_TITLE)));
  for (const o of old) await deleteStory(worldId, o.id);

  const actor = { worldId, userId, plan: opts.plan ?? "pro" };
  const storyId = await createStory(actor, { ownerId: userId }, {
    title: DEMO_STORY_TITLE,
    subtitle: "An interactive tale of the Cinder Coast",
    author: "Demo Author",
    cover: { style: "hardcover", color: "#1f3a4a", texture: "linen" },
    format: "interactive",
  });
  const [first] = await db.select().from(schema.chapters).where(eq(schema.chapters.storyId, storyId)).orderBy(asc(schema.chapters.sort));
  await db.update(schema.chapters).set({ title: "The Chart-Room" }).where(eq(schema.chapters.id, first.id));
  const second = await createChapter(actor, storyId, { title: "The Crossing", noDraft: true });

  const graph = demoFlow({ chapters: [first.id, second], cards: ids, props: { orenTrust: trust.id, grayStatus: status.id, grayRuler: ruler.id } });
  const story = (await db.query.stories.findFirst({ where: eq(schema.stories.id, storyId) }))!;
  const ydoc = buildFlowYDoc(graph, `${DEMO_STORY_TITLE} · story flow`);
  // The flow document was created a moment ago and nobody has it open, so writing its state directly is safe.
  await db.update(D).set({ yState: Y.encodeStateAsUpdate(ydoc), content: ydoc.getMap("data").toJSON() }).where(eq(D.id, story.flowDocId!));

  await publishFlow(worldId, story, null, ensurePublicSlug);
  const done = (await db.query.stories.findFirst({ where: eq(schema.stories.id, storyId), columns: { publishSlug: true } }))!;
  return { storyId, slug: done.publishSlug };
}
