// Helpers for authoring floor-plan templates (and anything else that generates indoor plans).
import { nanoid } from "nanoid";
import {
  DEFAULT_PLAN,
  DEFAULT_TEXT_COLOR,
  planTheme,
  type MapFixture,
  type MapFloor,
  type MapPin,
  type MapText,
  type MapWall,
  type MapZone,
  type PlanSettings,
  type SizeKey,
  type XY,
} from "../types";
import { fixtureDef } from "./fixtures";

export interface IndoorPlanData {
  plan: PlanSettings;
  floors: MapFloor[];
  zones: MapZone[];
  walls: MapWall[];
  fixtures: MapFixture[];
  labels: MapText[];
  pins: MapPin[];
}

export const WALL = 8;
export const OUTER_WALL = 12;

export function roomLabelStyle(plan: PlanSettings) {
  const th = planTheme(plan.theme);
  return { font: "Space Grotesk", size: 13, color: th.text, outline: th.paper, outlineWidth: 3, rotation: 0 };
}

export function roomOpacity(plan: PlanSettings) {
  return plan.theme === "paper" ? 0.55 : 0.85;
}

export class PlanBuilder {
  readonly data: IndoorPlanData;
  floorId = "";
  private colorIdx = 0;
  private z = 0;

  constructor(plan: Partial<PlanSettings> = {}) {
    this.data = { plan: { ...DEFAULT_PLAN, ...plan }, floors: [], zones: [], walls: [], fixtures: [], labels: [], pins: [] };
  }

  get theme() {
    return planTheme(this.data.plan.theme);
  }

  /** Start a new floor; everything added afterwards goes on it. */
  floor(name: string) {
    const id = nanoid(10);
    this.data.floors.push({ id, name, sort: this.data.floors.length });
    this.floorId = id;
    return this;
  }

  private ensureFloor() {
    if (!this.floorId) this.floor("Ground floor");
  }

  nextColor() {
    const c = this.theme.rooms[this.colorIdx % this.theme.rooms.length];
    this.colorIdx++;
    return c;
  }

  /** Polygon room (zone) with optional surrounding walls. Returns the zone id. */
  poly(points: XY[], name: string, o: { color?: string; walls?: boolean; thickness?: number; opacity?: number } = {}) {
    this.ensureFloor();
    const id = nanoid(10);
    this.data.zones.push({
      id,
      floorId: this.floorId,
      layerIds: [],
      points,
      label: name,
      color: o.color ?? this.nextColor(),
      opacity: o.opacity ?? roomOpacity(this.data.plan),
      pattern: "none",
      labelStyle: roomLabelStyle(this.data.plan),
      z: ++this.z,
    });
    if (o.walls !== false) this.wall(points, { closed: true, thickness: o.thickness });
    return id;
  }

  /** Rectangular room from its top-left corner. */
  room(x: number, y: number, w: number, h: number, name: string, o: { color?: string; walls?: boolean; thickness?: number; opacity?: number } = {}) {
    return this.poly(
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
      name,
      o,
    );
  }

  wall(points: XY[], o: { closed?: boolean; thickness?: number; color?: string } = {}) {
    this.ensureFloor();
    this.data.walls.push({ id: nanoid(10), floorId: this.floorId, layerIds: [], points, closed: !!o.closed, thickness: o.thickness ?? WALL, color: o.color ?? null, z: ++this.z });
    return this;
  }

  /** Any stamp from indoor/fixtures.tsx, centred at (x, y). */
  add(kind: string, x: number, y: number, o: { rot?: number; w?: number; h?: number; color?: string; label?: string } = {}) {
    this.ensureFloor();
    const def = fixtureDef(kind);
    this.data.fixtures.push({
      id: nanoid(10),
      floorId: this.floorId,
      layerIds: [],
      kind,
      x,
      y,
      w: o.w ?? def.w,
      h: o.h ?? def.h,
      rotation: o.rot ?? 0,
      color: o.color ?? null,
      label: o.label ?? "",
      z: ++this.z,
    });
    return this;
  }

  /**
   * Door on a wall centred at (x, y). rot 0 = horizontal wall, leaf swings up (−y); 180 swings down;
   * 90 = vertical wall swinging right (+x); 270 swings left.
   */
  door(x: number, y: number, rot = 0, o: { kind?: "door" | "double-door" | "sliding-door" | "archway" | "airlock"; w?: number; thickness?: number } = {}) {
    return this.add(o.kind ?? "door", x, y, { rot, w: o.w, h: o.thickness ?? WALL });
  }

  window(x: number, y: number, rot = 0, o: { w?: number; thickness?: number } = {}) {
    return this.add("window", x, y, { rot, w: o.w ?? 48, h: o.thickness ?? WALL });
  }

  /** `count` stamps starting at (x, y), stepping by (dx, dy). */
  row(kind: string, x: number, y: number, count: number, dx: number, dy: number, o: { rot?: number; w?: number; h?: number; color?: string } = {}) {
    for (let i = 0; i < count; i++) this.add(kind, x + i * dx, y + i * dy, o);
    return this;
  }

  /** cols × rows stamps starting at (x, y). */
  grid(kind: string, x: number, y: number, cols: number, rows: number, dx: number, dy: number, o: { rot?: number; w?: number; h?: number; color?: string } = {}) {
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) this.add(kind, x + i * dx, y + j * dy, o);
    return this;
  }

  label(x: number, y: number, text: string, o: { size?: SizeKey | number; color?: string; font?: string; bold?: boolean; italic?: boolean; rotation?: number } = {}) {
    this.ensureFloor();
    this.data.labels.push({
      id: nanoid(10),
      floorId: this.floorId,
      layerIds: [],
      x,
      y,
      text,
      font: o.font ?? "Fraunces",
      size: o.size ?? "sm",
      color: o.color ?? (this.data.plan.theme === "paper" ? this.theme.text : DEFAULT_TEXT_COLOR),
      bold: !!o.bold,
      italic: o.italic ?? true,
      rotation: o.rotation ?? 0,
      z: ++this.z,
    });
    return this;
  }

  build(): IndoorPlanData {
    this.ensureFloor();
    return this.data;
  }
}
