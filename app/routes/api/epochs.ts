import { and, eq } from "drizzle-orm";
import { fail, json, readBody, worldApi } from "~/lib/api.server";
import { db, schema } from "~/lib/db.server";
import { EPOCH_COLORS, cleanDateParts, dateEndPos, datePos, type Epoch } from "~/lib/epochs";
import { forgetEpoch, listEpochs } from "~/lib/epochs.server";
import { newId } from "~/lib/ids";
import type { Route } from "./+types/epochs";

/** World-level temporal periods (World settings → Periods). Date parts are always sent together (start*, end*). */
export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await worldApi(request, params.worldId);
  return json({ epochs: await listEpochs(world.id) });
}

type Fields = Partial<Omit<Epoch, "id">>;

function fields(body: Record<string, any>): Fields {
  const set: Fields = {};
  if (typeof body.name === "string") set.name = body.name.trim().slice(0, 120) || "Period";
  if ("startYear" in body) {
    const d = cleanDateParts(body.startYear, body.startMonth, body.startDay);
    Object.assign(set, { startYear: d.year, startMonth: d.month, startDay: d.day });
  }
  if ("endYear" in body) {
    const d = cleanDateParts(body.endYear, body.endMonth, body.endDay);
    Object.assign(set, { endYear: d.year, endMonth: d.month, endDay: d.day });
  }
  if (typeof body.color === "string" && /^#[0-9a-f]{3,8}$/i.test(body.color)) set.color = body.color;
  if ("sort" in body && Number.isFinite(Number(body.sort))) set.sort = Math.round(Number(body.sort));
  return set;
}

/** An explicit end must not come before the start. */
function badRange(e: Fields) {
  if (e.startYear == null || e.endYear == null) return false;
  return dateEndPos({ year: e.endYear, month: e.endMonth, day: e.endDay }) <= datePos({ year: e.startYear, month: e.startMonth, day: e.startDay });
}

export async function action({ request, params }: Route.ActionArgs) {
  const { world } = await worldApi(request, params.worldId, "editor");
  const body = await readBody(request);
  const inWorld = (id: string) => and(eq(schema.epochs.id, String(id)), eq(schema.epochs.worldId, world.id));

  if (request.method === "POST") {
    const all = await listEpochs(world.id);
    const set = fields(body);
    if (set.startYear == null) return fail("A period needs a start year");
    if (badRange(set)) return fail("The period ends before it starts");
    const epoch = {
      id: newId(),
      worldId: world.id,
      name: set.name ?? "Period",
      startYear: set.startYear,
      startMonth: set.startMonth ?? null,
      startDay: set.startDay ?? null,
      endYear: set.endYear ?? null,
      endMonth: set.endMonth ?? null,
      endDay: set.endDay ?? null,
      color: set.color ?? EPOCH_COLORS[all.length % EPOCH_COLORS.length],
      sort: set.sort ?? Math.max(-1, ...all.map((e) => e.sort)) + 1,
    };
    await db.insert(schema.epochs).values(epoch);
    const { worldId: _w, ...out } = epoch;
    return json({ epoch: out });
  }

  if (request.method === "PATCH") {
    // Reorder: { order: [id, id, …] } → sort 0, 1, 2…
    if (Array.isArray(body.order)) {
      await db.transaction(async (tx) => {
        for (const [i, id] of (body.order as unknown[]).entries()) await tx.update(schema.epochs).set({ sort: i }).where(inWorld(String(id)));
      });
      return json({ ok: true });
    }
    const current = await db.query.epochs.findFirst({ where: inWorld(body.id) });
    if (!current) return fail("Period not found", 404);
    const set = fields(body);
    if ("startYear" in set && set.startYear == null) return fail("A period needs a start year");
    if (badRange({ ...current, ...set })) return fail("The period ends before it starts");
    if (Object.keys(set).length) await db.update(schema.epochs).set(set).where(inWorld(body.id));
    return json({ ok: true });
  }

  if (request.method === "DELETE") {
    await forgetEpoch(world.id, String(body.id));
    return json({ ok: true });
  }
  return fail("Unsupported", 405);
}
