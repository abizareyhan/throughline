// Maps: image maps (background pixels), real-world maps (lng/lat) and indoor floor plans (plan units).
import { z } from "zod";
import { fixtureDef } from "~/features/map/indoor/fixtures";
import { INDOOR_TEMPLATES } from "~/features/map/indoor/templates";
import { DEFAULT_PLAN, PLAN_THEMES, planTheme, type PlanTheme } from "~/features/map/types";
import { presetRecipe, STYLE_PRESETS } from "~/features/map/world/style";
import { newId } from "~/lib/ids";
import { createDocument } from "~/lib/world.server";
import { actorOf, docFor, fail, worldFor } from "../context.server";
import { mediaImageSize } from "../image.server";
import { defineTool } from "../registry.server";
import { appUrl, loadNames, type Json, type Names } from "../util.server";
import { freshDoc, patchDoc } from "../write.server";
import { resolveFolder } from "./documents.server";

const xy = z.tuple([z.number(), z.number()]);
const points = z.array(xy).describe("[[x,y],…] — image: pixels; world: [lng,lat]; indoor: plan units.");
const cardRef = z.string().nullable().optional().describe("Linked card (title, alias or id); null unlinks.");
const layers = z.array(z.string()).optional().describe("Layer names or ids (unknown names are created).");
const floor = z.string().optional().describe("Indoor plans: floor name or id (default: first floor).");
const size = z.enum(["sm", "md", "lg"]);
const presetIds = STYLE_PRESETS.map((p) => p.id) as [string, ...string[]];
const themeIds = Object.keys(PLAN_THEMES) as [PlanTheme, ...PlanTheme[]];

const background = z.object({ url: z.string(), width: z.number().optional(), height: z.number().optional() }).describe("Image map background. Width/height (px) are read from uploaded images automatically.");
const camera = z.object({ center: xy.describe("[lng, lat]"), zoom: z.number().min(0).max(22), bearing: z.number().optional(), pitch: z.number().optional() });
const plan = z.object({ width: z.number().optional(), height: z.number().optional(), grid: z.number().optional(), theme: z.enum(themeIds).optional() });

const element = {
  pins: z.object({ id: z.string().optional(), x: z.number().optional(), y: z.number().optional(), label: z.string().optional(), card: cardRef, childMap: z.string().nullable().optional().describe("Nested map opened from the pin (map id or title)."), icon: z.string().optional().describe("lucide icon, e.g. castle, skull, tent."), color: z.string().optional(), size: size.optional(), layers, floor, hidden: z.boolean().optional() }),
  zones: z.object({ id: z.string().optional(), points: points.optional(), rect: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }).optional().describe("Rectangle shortcut instead of points."), label: z.string().optional(), card: cardRef, color: z.string().optional(), opacity: z.number().min(0).max(1).optional(), pattern: z.enum(["none", "hatch", "dots", "cross"]).optional(), layers, floor, hidden: z.boolean().optional() }),
  labels: z.object({ id: z.string().optional(), x: z.number().optional(), y: z.number().optional(), text: z.string().optional(), font: z.string().optional(), size: z.union([size, z.number()]).optional(), color: z.string().optional(), bold: z.boolean().optional(), italic: z.boolean().optional(), rotation: z.number().optional(), layers, floor, hidden: z.boolean().optional() }),
  paths: z.object({ id: z.string().optional(), points: points.optional(), label: z.string().optional(), card: cardRef, color: z.string().optional(), width: z.number().optional().describe("Screen px."), dash: z.enum(["solid", "dashed", "dotted"]).optional(), layers, floor, hidden: z.boolean().optional() }),
  floors: z.object({ id: z.string().optional(), name: z.string().optional(), sort: z.number().optional() }),
  walls: z.object({ id: z.string().optional(), points: points.optional(), closed: z.boolean().optional(), thickness: z.number().optional(), color: z.string().nullable().optional(), floor, hidden: z.boolean().optional() }),
  fixtures: z.object({ id: z.string().optional(), kind: z.string().optional().describe("Furniture/fixture kind, e.g. door, window, table, bed, desk, stairs, sofa."), x: z.number().optional(), y: z.number().optional(), w: z.number().optional(), h: z.number().optional(), rotation: z.number().optional(), color: z.string().nullable().optional(), label: z.string().optional(), card: cardRef, floor, hidden: z.boolean().optional() }),
  layers: z.object({ id: z.string().optional(), name: z.string().optional(), visible: z.boolean().optional(), sort: z.number().optional() }),
};

type Col = keyof typeof element;
const COLS = Object.keys(element) as Col[];
const REMOVE_KINDS = { pin: "pins", zone: "zones", room: "zones", label: "labels", path: "paths", route: "paths", floor: "floors", wall: "walls", fixture: "fixtures", layer: "layers" } as const;

async function resolveBackground(bg: z.infer<typeof background>) {
  let { width, height } = bg;
  if (!width || !height) {
    const s = await mediaImageSize(bg.url);
    if (s) ({ width, height } = s);
  }
  if (!width || !height) fail("Background width/height unknown — pass them, or import the image first with import_media_from_url and use its /media/<id> URL.");
  return { url: bg.url, width, height };
}

function settingsData(s: { base?: string; background?: { url: string; width: number; height: number } | null; camera?: z.infer<typeof camera>; stylePreset?: string; bounds?: [[number, number], [number, number]] | null; plan?: z.infer<typeof plan> }, existingPlan?: Json) {
  const data: Json = {};
  if (s.base) data.base = s.base;
  if (s.background !== undefined) data.background = s.background;
  if (s.camera) data.worldCamera = { center: s.camera.center, zoom: s.camera.zoom, bearing: s.camera.bearing ?? 0, pitch: s.camera.pitch ?? 0 };
  if (s.stylePreset) data.worldStyle = presetRecipe(s.stylePreset);
  if (s.bounds !== undefined) data.worldBounds = s.bounds;
  if (s.plan) data.plan = { ...DEFAULT_PLAN, ...(existingPlan ?? {}), ...Object.fromEntries(Object.entries(s.plan).filter(([, v]) => v !== undefined)) };
  return data;
}

/** Build the collection patch for an upsert (existing ids: partial merge; new: defaults filled in). */
function upsertElements(content: Json, input: Partial<Record<Col, Json[]>>, names: Names, warnings: string[]) {
  const data: Record<string, Record<string, Json>> = {};
  const created: Record<string, string[]> = {};
  const updated: Record<string, string[]> = {};
  const isIndoor = content.base === "indoor";
  const floors = Object.values((content.floors ?? {}) as Record<string, Json>).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const layersList = Object.values((content.layers ?? {}) as Record<string, Json>);
  const theme = planTheme(content.plan?.theme);

  // Floors and layers first so other elements can refer to them by name.
  const put = (col: string, id: string, item: Json, isNew: boolean) => {
    (data[col] ??= {})[id] = item;
    ((isNew ? created : updated)[col] ??= []).push(id);
  };
  for (const f of input.floors ?? []) {
    const exists = f.id && content.floors?.[f.id];
    const id = f.id || newId();
    const item = exists ? strip(f) : { id, name: f.name ?? `Floor ${floors.length + 1}`, sort: f.sort ?? floors.length, background: null };
    put("floors", id, item, !exists);
    if (!exists) floors.push(item);
  }
  for (const l of input.layers ?? []) {
    const exists = l.id && content.layers?.[l.id];
    const id = l.id || newId();
    const item = exists ? strip(l) : { id, name: l.name ?? "Layer", visible: l.visible ?? true, sort: l.sort ?? layersList.length };
    put("layers", id, item, !exists);
    if (!exists) layersList.push(item);
  }
  const floorId = (ref: string | undefined) => {
    if (!ref) return isIndoor ? (floors[0]?.id ?? null) : undefined;
    const f = floors.find((x) => x.id === ref || String(x.name).toLowerCase() === ref.toLowerCase());
    if (!f) fail(`No floor “${ref}”. Floors: ${floors.map((x) => x.name).join(", ") || "(none — add one with floors: [{name}])"}.`);
    return f.id;
  };
  const layerIds = (refs: string[] | undefined) =>
    refs?.map((ref) => {
      let l = layersList.find((x) => x.id === ref || String(x.name).toLowerCase() === ref.toLowerCase());
      if (!l) {
        l = { id: newId(), name: ref, visible: true, sort: layersList.length };
        layersList.push(l);
        put("layers", l.id, l, true);
      }
      return l.id;
    });
  const card = (ref: string | null | undefined, kinds: readonly string[] = ["card"]) => {
    if (ref === undefined) return undefined;
    if (ref === null || ref === "") return null;
    const r = names.find(ref, kinds);
    if (!r) warnings.push(`No ${kinds.join("/")} matches “${ref}” — left unlinked.`);
    return r?.id ?? null;
  };
  const zIndex = (col: string) => Object.values((content[col] ?? {}) as Record<string, Json>).reduce((m, x) => Math.max(m, x.z ?? 0), 0) + 1;

  for (const col of ["pins", "zones", "labels", "paths", "walls", "fixtures"] as const) {
    let z = zIndex(col);
    for (const raw of input[col] ?? []) {
      const exists = !!(raw.id && content[col]?.[raw.id]);
      const id = raw.id || newId();
      const { card: c, childMap, layers: ls, floor: fl, rect, ...rest } = raw;
      const item: Json = strip(rest);
      if (rect) item.points = [[rect.x, rect.y], [rect.x + rect.w, rect.y], [rect.x + rect.w, rect.y + rect.h], [rect.x, rect.y + rect.h]];
      const cid = card(c);
      if (cid !== undefined) item.cardId = cid;
      if (childMap !== undefined) item.childMapId = card(childMap, ["map"]);
      const lids = layerIds(ls);
      if (lids) item.layerIds = lids;
      const fid = exists && fl === undefined ? undefined : floorId(fl);
      if (fid !== undefined) item.floorId = fid;
      if (!exists) {
        item.id = id;
        item.z = z++;
        item.layerIds ??= [];
        if (col === "pins") {
          if (item.x === undefined || item.y === undefined) fail("New pins need x and y.");
          Object.assign(item, { label: item.label ?? "", icon: item.icon ?? "map-pin", color: item.color ?? "#fbbf24", size: item.size ?? "md" }, { ...item });
        } else if (col === "zones") {
          if (!item.points || item.points.length < 3) fail("New zones/rooms need at least 3 points (or a rect).");
          const color = item.color ?? (isIndoor ? theme.rooms[Object.keys(content.zones ?? {}).length % theme.rooms.length] : "#60a5fa");
          Object.assign(item, { label: item.label ?? "", color, opacity: item.opacity ?? (isIndoor ? 0.55 : 0.3), pattern: item.pattern ?? "none" }, { ...item, color });
        } else if (col === "labels") {
          if (item.x === undefined || item.y === undefined) fail("New labels need x and y.");
          Object.assign(item, { text: item.text ?? "", font: item.font ?? "Space Grotesk", size: item.size ?? "md", color: item.color ?? (isIndoor ? theme.text : "#f5f0e1"), bold: !!item.bold, italic: !!item.italic, rotation: item.rotation ?? 0 }, { ...item });
        } else if (col === "paths") {
          if (!item.points || item.points.length < 2) fail("New paths/routes need at least 2 points.");
          Object.assign(item, { label: item.label ?? "", color: item.color ?? "#f97316", width: item.width ?? 4, dash: item.dash ?? "solid" }, { ...item });
        } else if (col === "walls") {
          if (!item.points || item.points.length < 2) fail("New walls need at least 2 points.");
          Object.assign(item, { thickness: item.thickness ?? 10, closed: !!item.closed }, { ...item });
        } else if (col === "fixtures") {
          if (!item.kind || item.x === undefined || item.y === undefined) fail("New fixtures need kind, x and y.");
          const def = fixtureDef(item.kind);
          Object.assign(item, { w: item.w ?? def.w, h: item.h ?? def.h, rotation: item.rotation ?? 0 }, { ...item });
        }
      }
      put(col, id, item, !exists);
    }
  }
  return { data, created, updated };
}

const strip = (o: Json) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export const mapTools = [
  defineTool({
    name: "create_map",
    title: "Create map",
    kind: "write",
    description:
      "Create a map in one go. base image: a background image (x,y = pixels). base world: a real-world map (x = longitude, y = latitude) with a camera and style preset. base indoor: a floor plan (plan units, 40 ≈ 1 m) — blank with named floors or from a template (classroom, cafe, tavern, dungeon, spaceship-deck…). Then add pins, zones/rooms, labels, routes with edit_map.",
    input: {
      worldId: z.string(),
      title: z.string().min(1),
      base: z.enum(["image", "world", "indoor"]),
      background: background.optional(),
      camera: camera.optional().describe("world: initial view."),
      stylePreset: z.enum(presetIds).optional().describe("world: map style (default atlas)."),
      bounds: z.tuple([xy, xy]).optional().describe("world: [[west,south],[east,north]] pan limit."),
      plan: plan.optional(),
      indoorTemplate: z.enum(INDOOR_TEMPLATES.map((t) => t.id) as [string, ...string[]]).optional(),
      floors: z.array(z.string()).optional().describe("indoor (blank): floor names, default [\"Ground floor\"]."),
      folder: z.string().optional(),
    },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId, "editor", true);
      const folderId = await resolveFolder(args.worldId, args.folder);
      const data: Json = { base: args.base };
      if (args.base === "image") {
        if (!args.background) fail("Image maps need a background {url, width?, height?}.");
        data.background = await resolveBackground(args.background);
      } else if (args.base === "world") {
        Object.assign(data, settingsData({ camera: args.camera ?? { center: [0, 20], zoom: 1.5 }, stylePreset: args.stylePreset ?? "atlas", bounds: args.bounds }));
      } else if (args.indoorTemplate) {
        const t = INDOOR_TEMPLATES.find((x) => x.id === args.indoorTemplate)!.build();
        const byId = <T extends { id: string }>(xs: T[]) => Object.fromEntries(xs.map((x) => [x.id, x]));
        Object.assign(data, { plan: { ...t.plan, ...strip(args.plan ?? {}) }, floors: byId(t.floors), zones: byId(t.zones), walls: byId(t.walls), fixtures: byId(t.fixtures), labels: byId(t.labels), pins: byId(t.pins) });
      } else {
        const floors = (args.floors?.length ? args.floors : ["Ground floor"]).map((name, i) => ({ id: newId(), name, sort: i, background: null }));
        Object.assign(data, { plan: { ...DEFAULT_PLAN, ...strip(args.plan ?? {}) }, floors: Object.fromEntries(floors.map((f) => [f.id, f])) });
      }
      const id = await createDocument({ ...actorOf(ctx, args.worldId), kind: "map", title: args.title, folderId: folderId ?? null });
      await patchDoc(args.worldId, id, { data });
      const doc = await freshDoc(id);
      const c = doc.content as Json;
      return {
        id,
        title: doc.title,
        base: args.base,
        url: appUrl(ctx, args.worldId, id),
        floors: Object.values(c.floors ?? {}).map((f: any) => ({ id: f.id, name: f.name })),
        rooms: Object.values(c.zones ?? {}).map((z: any) => ({ id: z.id, label: z.label, floorId: z.floorId })),
        ...(c.background ? { background: c.background } : {}),
      };
    },
  }),

  defineTool({
    name: "edit_map",
    title: "Edit map",
    kind: "write",
    description:
      "Add, update or remove map elements in ONE live change. Elements with an existing `id` are partially updated; without `id` they are created (defaults filled in). Coordinates depend on the map base (see get_document → coordinates): image = background pixels, world = [lng, lat], indoor = plan units. Rooms are zones with a floor. Link elements to cards with `card` (title or id). `settings` changes base/background/camera/style/plan.",
    input: {
      mapId: z.string(),
      settings: z
        .object({ base: z.enum(["image", "world", "indoor"]).optional(), background: background.nullable().optional(), camera: camera.optional(), stylePreset: z.enum(presetIds).optional(), bounds: z.tuple([xy, xy]).nullable().optional(), plan: plan.optional() })
        .optional(),
      pins: z.array(element.pins).optional(),
      zones: z.array(element.zones).optional(),
      rooms: z.array(element.zones).optional().describe("Indoor rooms (zones on a floor)."),
      labels: z.array(element.labels).optional(),
      paths: z.array(element.paths).optional().describe("Routes / roads / rivers."),
      floors: z.array(element.floors).optional(),
      walls: z.array(element.walls).optional(),
      fixtures: z.array(element.fixtures).optional(),
      layers: z.array(element.layers).optional(),
      remove: z.array(z.object({ kind: z.enum(Object.keys(REMOVE_KINDS) as [keyof typeof REMOVE_KINDS]), id: z.string() })).optional(),
    },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.mapId, "editor", true, ["map"]);
      const names = await loadNames(doc.worldId);
      const warnings: string[] = [];
      const content = (doc.content ?? {}) as Json;
      const s = args.settings;
      const settings = s ? settingsData({ ...s, background: s.background === undefined ? undefined : s.background ? await resolveBackground(s.background) : null }, content.plan) : {};
      const merged = { ...content, ...settings };
      const input: Partial<Record<Col, Json[]>> = {};
      for (const col of COLS) if (args[col]) input[col] = args[col] as Json[];
      if (args.rooms) input.zones = [...(input.zones ?? []), ...(args.rooms as Json[])];
      const { data, created, updated } = upsertElements(merged, input, names, warnings);
      const removeItems: Record<string, string[]> = {};
      for (const r of args.remove ?? []) (removeItems[REMOVE_KINDS[r.kind]] ??= []).push(r.id);
      await patchDoc(doc.worldId, doc.id, { data: { ...settings, ...data }, mergeItems: true, removeItems });
      return { ok: true, created, updated, removed: removeItems, warnings };
    },
  }),
];
