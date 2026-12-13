// Ready-made floor plans for the indoor map editor. Every layout here is original; names are generic.
// Units: grid = 20 ≈ half a metre. Each `build()` makes a fresh PlanBuilder so ids are new every time.
import { PlanBuilder, type IndoorPlanData, OUTER_WALL, WALL } from "./builder";

export const INDOOR_GENRES = ["Modern", "School", "Fantasy", "Sci-Fi", "Horror"];

export interface IndoorTemplate {
  id: string;
  name: string;
  blurb: string;
  genres: string[];
  build: () => IndoorPlanData;
}

// ─── Small layout helpers ────────────────────────────────────────────────────

/** Rectangular table centred at (x, y) with `perSide` chairs along each long side and optional end chairs. */
function tableSet(b: PlanBuilder, x: number, y: number, o: { w?: number; h?: number; perSide?: number; ends?: boolean; kind?: string } = {}) {
  const w = o.w ?? 64;
  const h = o.h ?? 40;
  const n = o.perSide ?? 2;
  b.add(o.kind ?? "table", x, y, { w, h });
  const step = w / n;
  for (let i = 0; i < n; i++) {
    const cx = x - w / 2 + step * (i + 0.5);
    b.add("chair", cx, y - h / 2 - 11, { rot: 0 });
    b.add("chair", cx, y + h / 2 + 11, { rot: 180 });
  }
  if (o.ends) {
    b.add("chair", x - w / 2 - 11, y, { rot: 270 });
    b.add("chair", x + w / 2 + 11, y, { rot: 90 });
  }
}

/** Round table with four chairs (N, S, W, E). */
function roundSet(b: PlanBuilder, x: number, y: number, o: { size?: number; seats?: 2 | 4 } = {}) {
  const s = o.size ?? 44;
  const r = s / 2 + 11;
  b.add("round-table", x, y, { w: s, h: s });
  if ((o.seats ?? 4) === 4) {
    b.add("chair", x, y - r, { rot: 0 });
    b.add("chair", x, y + r, { rot: 180 });
  }
  b.add("chair", x - r, y, { rot: 270 });
  b.add("chair", x + r, y, { rot: 90 });
}

/** Four computer desks back to back (two face down, two face up) with their chairs. */
function deskPod(b: PlanBuilder, x: number, y: number) {
  for (const dx of [-20, 20]) {
    b.add("computer", x + dx, y - 13, { rot: 180 });
    b.add("chair", x + dx, y - 38, { rot: 0 });
    b.add("computer", x + dx, y + 13, { rot: 0 });
    b.add("chair", x + dx, y + 38, { rot: 180 });
  }
}

// ─── Templates ───────────────────────────────────────────────────────────────

function classroom(): IndoorPlanData {
  const b = new PlanBuilder({ width: 560, height: 480, grid: 20, theme: "paper" });
  b.floor("Classroom");
  b.room(80, 80, 400, 320, "Room 2-B", { thickness: OUTER_WALL });
  // Front wall: board, teacher's desk with its chair between desk and board.
  b.add("board", 280, 94, { w: 140 });
  b.add("teacher-desk", 390, 140, { rot: 180 });
  // Five columns × four rows of student desks, all facing the board.
  b.grid("school-desk", 160, 190, 5, 4, 60, 50);
  // Back wall storage.
  b.add("locker", 360, 382, { w: 126 });
  b.add("shelf", 170, 383, { w: 100 });
  b.add("plant", 450, 378);
  b.add("plant", 108, 112);
  // Windows along the left wall, door near the front on the right.
  for (const y of [150, 240, 330]) b.window(80, y, 90, { w: 60, thickness: OUTER_WALL });
  b.door(480, 140, 270, { thickness: OUTER_WALL });
  return b.build();
}

function schoolHallway(): IndoorPlanData {
  const b = new PlanBuilder({ width: 1180, height: 800, grid: 20, theme: "paper" });
  b.floor("Floor 1");
  b.room(80, 280, 140, 240, "Stairwell");
  b.room(220, 340, 880, 120, "Corridor");

  const topClass = (x0: number, name: string) => {
    b.room(x0, 80, 300, 260, name);
    b.add("board", x0 + 150, 94, { w: 120 });
    b.add("teacher-desk", x0 + 150, 135, { rot: 180 });
    b.grid("school-desk", x0 + 75, 190, 4, 3, 50, 48);
    b.add("shelf", x0 + 240, 322, { w: 60 });
    b.window(x0 + 45, 80, 0, { w: 50, thickness: OUTER_WALL });
    b.window(x0 + 255, 80, 0, { w: 50, thickness: OUTER_WALL });
    b.door(x0 + 35, 340, 0);
  };
  const bottomClass = (x0: number, name: string) => {
    b.room(x0, 460, 300, 260, name);
    b.add("board", x0 + 150, 706, { w: 120 });
    b.add("teacher-desk", x0 + 150, 665);
    b.grid("school-desk", x0 + 75, 514, 4, 3, 50, 48, { rot: 180 });
    b.add("shelf", x0 + 240, 478, { w: 60 });
    b.window(x0 + 45, 720, 180, { w: 50, thickness: OUTER_WALL });
    b.window(x0 + 255, 720, 180, { w: 50, thickness: OUTER_WALL });
    b.door(x0 + 35, 460, 180);
  };
  topClass(220, "Room 1-A");
  topClass(520, "Room 1-B");
  bottomClass(220, "Room 1-C");
  bottomClass(520, "Room 1-D");

  // Restrooms: three stalls each, sinks on the side wall.
  const restroom = (x0: number, name: string) => {
    b.room(x0, 80, 140, 260, name);
    b.row("toilet", x0 + 30, 102, 3, 40, 0);
    b.wall([[x0 + 50, 80], [x0 + 50, 150]], { thickness: WALL / 2 });
    b.wall([[x0 + 90, 80], [x0 + 90, 150]], { thickness: WALL / 2 });
    b.add("sink", x0 + 120, 240, { rot: 90 });
    b.add("sink", x0 + 120, 290, { rot: 90 });
    b.door(x0 + 40, 340, 0);
  };
  restroom(820, "Restroom A");
  restroom(960, "Restroom B");

  b.room(820, 460, 280, 260, "Staff room");
  tableSet(b, 970, 590, { w: 100, h: 50, ends: true });
  b.add("counter", 960, 698, { w: 120, rot: 180 });
  b.add("sink", 1045, 700, { rot: 180 });
  b.add("fridge", 1076, 698, { rot: 180 });
  b.add("shelf", 1082, 560, { rot: 90 });
  b.add("plant", 850, 690);
  b.door(860, 460, 180);
  b.window(1100, 590, 90, { w: 60, thickness: OUTER_WALL });

  // Corridor: lockers on both sides, stairwell at the west end, window at the east end.
  for (const y of [360, 440]) for (const x of [335, 430, 635, 730]) b.add("locker", x, y, { rot: y === 360 ? 0 : 180 });
  b.add("plant", 1072, 440);
  b.door(220, 400, 90, { kind: "archway", w: 80 });
  b.window(1100, 400, 90, { w: 60, thickness: OUTER_WALL });
  b.add("stairs", 125, 400);
  b.add("stairs", 175, 400, { rot: 180 });

  // Exterior shell.
  b.wall(
    [
      [80, 280],
      [220, 280],
      [220, 80],
      [1100, 80],
      [1100, 720],
      [220, 720],
      [220, 520],
      [80, 520],
    ],
    { closed: true, thickness: OUTER_WALL },
  );
  return b.build();
}

function schoolRooftop(): IndoorPlanData {
  const b = new PlanBuilder({ width: 760, height: 560, grid: 20, theme: "paper" });
  b.floor("Rooftop");
  b.room(80, 80, 600, 400, "Roof deck", { thickness: 6, color: "#d6d3d1" });
  // Safety railing just inside the parapet.
  b.add("railing", 380, 92, { w: 572 });
  b.add("railing", 380, 468, { w: 572 });
  b.add("railing", 92, 280, { w: 364, rot: 90 });
  b.add("railing", 668, 280, { w: 364, rot: 90 });
  // Stairwell hut.
  b.room(120, 120, 140, 160, "Stairwell");
  b.add("stairs", 190, 190, { rot: 180 });
  b.door(190, 280, 180);
  // Plant room kit.
  b.add("water-tank", 500, 170, { w: 64, h: 64 });
  b.row("ac-unit", 610, 150, 3, 0, 50);
  // Lunch spot.
  roundSet(b, 380, 330);
  roundSet(b, 500, 330);
  b.add("bench", 360, 440);
  b.add("bench", 480, 440);
  b.add("bench", 120, 400, { rot: 90 });
  b.add("plant", 290, 440);
  b.add("plant", 560, 440);
  b.add("plant", 120, 330);
  b.label(380, 520, "Rooftop", { size: "md" });
  return b.build();
}

function cafe(): IndoorPlanData {
  const b = new PlanBuilder({ width: 760, height: 580, grid: 20, theme: "paper" });
  b.floor("Ground floor");
  b.room(80, 80, 300, 140, "Kitchen");
  b.room(380, 80, 160, 140, "Storage");
  b.room(540, 80, 140, 140, "Restroom");
  b.room(80, 220, 600, 280, "Café");
  b.wall(
    [
      [80, 80],
      [680, 80],
      [680, 500],
      [80, 500],
    ],
    { closed: true, thickness: OUTER_WALL },
  );
  // Kitchen
  b.add("stove", 125, 104);
  b.add("stove", 155, 104);
  b.add("counter", 260, 104, { w: 120 });
  b.add("sink", 345, 104);
  b.add("fridge", 110, 190, { rot: 90 });
  b.add("counter", 220, 165, { w: 100 });
  b.door(335, 220, 0);
  b.door(380, 150, 90);
  // Storage
  b.add("shelf", 460, 100, { w: 120 });
  b.add("shelf", 522, 160, { rot: 90 });
  b.add("crate", 430, 190);
  b.add("crate", 455, 190);
  b.add("barrel", 490, 190);
  // Restroom
  b.add("toilet", 640, 104);
  b.add("sink", 580, 100);
  b.door(600, 220, 0);
  // Service counter with a back counter behind it and stools in front.
  b.add("counter", 205, 240, { w: 170, h: 20 });
  b.add("counter", 230, 300, { w: 200, rot: 180 });
  b.row("bar-stool", 150, 330, 6, 32, 0);
  // Seating
  for (const x of [180, 300, 420]) roundSet(b, x, 410);
  roundSet(b, 580, 290);
  roundSet(b, 580, 400);
  b.add("plant", 520, 475);
  b.add("plant", 650, 470);
  b.add("plant", 110, 470);
  // Street side: double entrance door and big windows.
  b.door(580, 500, 0, { kind: "double-door", thickness: OUTER_WALL });
  for (const x of [160, 300, 420]) b.window(x, 500, 180, { w: 70, thickness: OUTER_WALL });
  b.window(680, 350, 90, { w: 60, thickness: OUTER_WALL });
  return b.build();
}

function apartment(): IndoorPlanData {
  const b = new PlanBuilder({ width: 760, height: 560, grid: 20, theme: "paper" });
  b.floor("Apartment");
  b.room(80, 80, 220, 220, "Bedroom");
  b.room(300, 80, 140, 140, "Bathroom");
  b.room(440, 80, 240, 180, "Kitchen");
  b.room(300, 220, 140, 260, "Entry hall");
  b.room(440, 260, 240, 220, "Living room");
  b.room(80, 300, 220, 180, "Study");
  b.wall(
    [
      [80, 80],
      [680, 80],
      [680, 480],
      [80, 480],
    ],
    { closed: true, thickness: OUTER_WALL },
  );
  // Doors
  b.door(300, 260, 270);
  b.door(370, 220, 0);
  b.door(300, 340, 270);
  b.door(440, 320, 90);
  b.door(560, 260, 0, { kind: "archway", w: 80 });
  b.door(370, 480, 0, { thickness: OUTER_WALL });
  // Windows
  b.window(80, 190, 90, { w: 60, thickness: OUTER_WALL });
  b.window(190, 80, 0, { w: 60, thickness: OUTER_WALL });
  b.window(370, 80, 0, { w: 36, thickness: OUTER_WALL });
  b.window(560, 80, 0, { w: 60, thickness: OUTER_WALL });
  b.window(680, 370, 90, { w: 60, thickness: OUTER_WALL });
  b.window(560, 480, 180, { w: 60, thickness: OUTER_WALL });
  b.window(80, 350, 90, { w: 48, thickness: OUTER_WALL });
  // Bedroom
  b.add("bed", 170, 135, { w: 80, h: 90 });
  b.add("lamp", 112, 100);
  b.add("lamp", 228, 100);
  b.add("wardrobe", 276, 130, { rot: 90 });
  b.add("rug", 170, 230, { w: 100, h: 50 });
  // Bathroom
  b.add("bathtub", 360, 104, { rot: 90 });
  b.add("toilet", 418, 165, { rot: 90 });
  b.add("sink", 320, 165, { rot: 270 });
  // Kitchen
  b.add("fridge", 468, 102);
  b.add("stove", 500, 101);
  b.add("counter", 560, 104, { w: 80 });
  b.add("sink", 620, 102);
  tableSet(b, 560, 190);
  // Living room
  b.add("tv", 666, 370, { rot: 90 });
  b.add("sofa", 520, 370, { rot: 270 });
  b.add("rug", 590, 370, { rot: 90 });
  b.add("table", 590, 370, { w: 50, h: 30, rot: 90 });
  b.add("armchair", 590, 448, { rot: 180 });
  b.add("plant", 660, 280);
  b.add("lamp", 470, 450);
  // Hall
  b.add("shelf", 316, 420, { w: 60, rot: 90 });
  b.add("rug", 370, 350, { w: 50, h: 90 });
  b.add("plant", 420, 460);
  // Study
  b.add("computer", 104, 420, { rot: 270 });
  b.add("chair", 134, 420, { rot: 90 });
  b.add("shelf", 220, 462, { w: 100 });
  b.add("armchair", 200, 340);
  return b.build();
}

function house(): IndoorPlanData {
  const b = new PlanBuilder({ width: 720, height: 560, grid: 20, theme: "paper" });
  const shell = () =>
    b.wall(
      [
        [80, 80],
        [640, 80],
        [640, 480],
        [80, 480],
      ],
      { closed: true, thickness: OUTER_WALL },
    );

  // ── Ground floor ──
  b.floor("Ground floor");
  b.room(80, 80, 220, 400, "Living room");
  b.room(300, 80, 120, 120, "WC");
  b.room(300, 200, 120, 280, "Hall");
  b.room(420, 80, 220, 260, "Kitchen & dining");
  b.room(420, 340, 220, 140, "Study");
  shell();
  b.add("stairs", 390, 390);
  b.door(335, 480, 0, { thickness: OUTER_WALL });
  b.door(300, 400, 270);
  b.door(360, 200, 0);
  b.door(420, 260, 90);
  b.door(530, 340, 180);
  b.add("plant", 320, 224);
  // Living room
  b.add("tv", 94, 200, { rot: 90 });
  b.add("sofa", 220, 200, { rot: 90 });
  b.add("rug", 160, 200, { rot: 90 });
  b.add("table", 160, 200, { w: 50, h: 30, rot: 90 });
  b.add("armchair", 160, 110);
  b.add("shelf", 96, 380, { w: 100, rot: 90 });
  b.add("piano", 190, 450, { rot: 180 });
  b.add("plant", 270, 450);
  b.window(80, 290, 90, { w: 60, thickness: OUTER_WALL });
  b.window(190, 80, 0, { w: 60, thickness: OUTER_WALL });
  b.window(240, 480, 180, { w: 40, thickness: OUTER_WALL });
  // WC
  b.add("toilet", 390, 104);
  b.add("sink", 330, 100);
  b.window(360, 80, 0, { w: 30, thickness: OUTER_WALL });
  // Kitchen & dining
  b.add("fridge", 446, 102);
  b.add("counter", 515, 104, { w: 100 });
  b.add("stove", 590, 101);
  b.add("sink", 620, 160, { rot: 90 });
  tableSet(b, 545, 240, { w: 100, h: 50, ends: true });
  b.window(515, 80, 0, { w: 60, thickness: OUTER_WALL });
  b.window(640, 240, 90, { w: 60, thickness: OUTER_WALL });
  // Study
  b.add("computer", 560, 456, { rot: 180 });
  b.add("chair", 560, 425);
  b.add("shelf", 624, 410, { rot: 90 });
  b.add("armchair", 460, 440);
  b.window(600, 480, 180, { w: 48, thickness: OUTER_WALL });

  // ── Upstairs ── (stairs in the same spot as below)
  b.floor("Upstairs");
  b.room(80, 80, 220, 200, "Bedroom 2");
  b.room(80, 280, 220, 200, "Bedroom 3");
  b.room(300, 80, 120, 120, "Bathroom");
  b.room(300, 200, 120, 280, "Landing");
  b.room(420, 80, 220, 260, "Main bedroom");
  b.room(420, 340, 220, 140, "Dressing room");
  shell();
  b.add("stairs", 390, 390);
  b.add("railing", 364, 390, { rot: 90 });
  b.add("plant", 320, 224);
  b.door(300, 240, 270);
  b.door(300, 380, 270);
  b.door(360, 200, 0);
  b.door(420, 260, 90);
  b.door(560, 340, 180);
  // Bedroom 2
  b.add("bed", 170, 135);
  b.add("lamp", 120, 100);
  b.add("desk", 240, 104);
  b.add("chair", 240, 130, { rot: 180 });
  b.add("wardrobe", 102, 230, { rot: 90 });
  b.window(170, 80, 0, { w: 48, thickness: OUTER_WALL });
  b.window(80, 150, 90, { w: 48, thickness: OUTER_WALL });
  // Bedroom 3
  b.add("bed", 150, 335);
  b.add("lamp", 100, 300);
  b.add("wardrobe", 190, 458);
  b.add("chest", 230, 300);
  b.window(80, 380, 90, { w: 48, thickness: OUTER_WALL });
  // Bathroom
  b.add("bathtub", 360, 104, { rot: 90 });
  b.add("toilet", 398, 165, { rot: 90 });
  b.add("sink", 320, 160, { rot: 270 });
  b.window(360, 80, 0, { w: 30, thickness: OUTER_WALL });
  // Main bedroom
  b.add("bed", 530, 135, { w: 80, h: 90 });
  b.add("lamp", 475, 100);
  b.add("lamp", 585, 100);
  b.add("wardrobe", 444, 170, { rot: 90 });
  b.add("rug", 530, 250, { w: 100, h: 60 });
  b.add("armchair", 600, 300);
  b.window(530, 80, 0, { w: 60, thickness: OUTER_WALL });
  b.window(640, 220, 90, { w: 60, thickness: OUTER_WALL });
  // Dressing room
  b.add("wardrobe", 480, 458);
  b.add("wardrobe", 600, 458);
  b.add("shelf", 436, 410, { w: 60, rot: 90 });
  b.window(640, 410, 90, { w: 40, thickness: OUTER_WALL });
  return b.build();
}

function officeFloor(): IndoorPlanData {
  const b = new PlanBuilder({ width: 1160, height: 760, grid: 20, theme: "blueprint" });
  b.floor("Level 3");
  b.room(80, 80, 620, 380, "Open office");
  b.room(700, 80, 190, 200, "Meeting room 1");
  b.room(890, 80, 190, 200, "Meeting room 2");
  b.room(700, 280, 380, 80, "Corridor");
  b.room(700, 360, 200, 320, "Kitchenette");
  b.room(900, 360, 90, 200, "Restroom A");
  b.room(990, 360, 90, 200, "Restroom B");
  b.room(900, 560, 180, 120, "Storage");
  b.room(80, 460, 380, 220, "Reception");
  b.room(460, 460, 240, 220, "Lift core");
  b.wall(
    [
      [80, 80],
      [1080, 80],
      [1080, 680],
      [80, 680],
    ],
    { closed: true, thickness: OUTER_WALL },
  );
  // Openings
  b.door(270, 460, 0, { kind: "archway", w: 80 });
  b.door(580, 460, 0, { kind: "archway", w: 80 });
  b.door(460, 570, 90, { kind: "archway", w: 80 });
  b.door(700, 320, 90, { kind: "archway", w: 50 });
  b.door(745, 280, 0);
  b.door(935, 280, 0);
  b.door(800, 360, 180);
  b.door(945, 360, 180);
  b.door(1035, 360, 180);
  b.door(900, 620, 90);
  b.door(270, 680, 0, { kind: "double-door", thickness: OUTER_WALL });
  for (const x of [160, 280, 400, 520, 640]) b.window(x, 80, 0, { w: 60, thickness: OUTER_WALL });
  b.window(740, 80, 0, { w: 40, thickness: OUTER_WALL });
  b.window(850, 80, 0, { w: 40, thickness: OUTER_WALL });
  b.window(985, 80, 0, { w: 60, thickness: OUTER_WALL });
  b.window(1080, 320, 90, { w: 40, thickness: OUTER_WALL });
  for (const y of [180, 340, 570]) b.window(80, y, 90, { w: 60, thickness: OUTER_WALL });
  b.window(150, 680, 180, { w: 60, thickness: OUTER_WALL });
  b.window(390, 680, 180, { w: 60, thickness: OUTER_WALL });
  // Open office: eight pods of four desks.
  for (const x of [170, 300, 430, 560]) for (const y of [175, 345]) deskPod(b, x, y);
  b.add("shelf", 682, 160, { w: 100, rot: 90 });
  b.add("plant", 110, 110);
  b.add("plant", 660, 430);
  // Meeting rooms
  tableSet(b, 795, 170, { w: 110, h: 56, ends: true });
  b.add("tv", 795, 94, { w: 60 });
  b.add("plant", 870, 255);
  tableSet(b, 985, 175, { w: 90, h: 50 });
  b.add("board", 1066, 180, { rot: 90 });
  // Kitchenette
  b.add("counter", 724, 500, { rot: 90 });
  b.add("sink", 720, 590, { rot: 270 });
  b.add("fridge", 722, 640, { rot: 90 });
  roundSet(b, 820, 520);
  roundSet(b, 820, 625);
  // Restrooms
  b.add("toilet", 945, 532, { rot: 180 });
  b.add("sink", 920, 440, { rot: 270 });
  b.add("toilet", 1035, 532, { rot: 180 });
  b.add("sink", 1060, 440, { rot: 90 });
  // Storage
  b.add("shelf", 990, 662, { w: 140 });
  b.add("shelf", 1062, 610, { w: 60, rot: 90 });
  // Reception
  b.add("counter", 180, 560, { rot: 90 });
  b.add("chair", 135, 560, { rot: 270 });
  b.add("sofa", 380, 650, { rot: 180 });
  b.add("table", 380, 600, { w: 50, h: 30 });
  b.add("armchair", 320, 600, { rot: 270 });
  b.add("plant", 440, 652);
  b.add("plant", 110, 650);
  // Lift core
  b.add("elevator", 520, 642);
  b.add("elevator", 590, 642);
  b.add("stairs", 670, 560);
  b.add("plant", 1050, 320);
  return b.build();
}

function tavern(): IndoorPlanData {
  const b = new PlanBuilder({ width: 840, height: 640, grid: 20, theme: "paper" });
  const shell = () =>
    b.wall(
      [
        [80, 80],
        [760, 80],
        [760, 560],
        [80, 560],
      ],
      { closed: true, thickness: OUTER_WALL },
    );

  // ── Common room ──
  b.floor("Common room");
  b.room(80, 80, 440, 480, "Common room");
  b.room(520, 80, 240, 220, "Kitchen");
  b.room(520, 300, 240, 140, "Storeroom");
  b.room(520, 440, 240, 120, "Stairs");
  shell();
  b.door(520, 250, 90);
  b.door(620, 300, 180);
  b.door(520, 500, 90, { kind: "archway", w: 60 });
  b.door(760, 200, 270, { thickness: OUTER_WALL });
  b.door(430, 560, 0, { kind: "double-door", thickness: OUTER_WALL });
  b.window(200, 80, 0, { w: 60, thickness: OUTER_WALL });
  b.window(320, 80, 0, { w: 60, thickness: OUTER_WALL });
  b.window(80, 170, 90, { w: 60, thickness: OUTER_WALL });
  b.window(80, 460, 90, { w: 60, thickness: OUTER_WALL });
  b.window(160, 560, 180, { w: 60, thickness: OUTER_WALL });
  b.window(320, 560, 180, { w: 60, thickness: OUTER_WALL });
  b.window(700, 80, 0, { w: 48, thickness: OUTER_WALL });
  b.window(760, 500, 90, { w: 48, thickness: OUTER_WALL });
  // Bar
  b.add("counter", 440, 200, { w: 160, rot: 90, color: "#9a6b3f" });
  b.row("bar-stool", 405, 140, 4, 0, 40);
  b.add("barrel", 500, 110);
  b.add("barrel", 500, 135);
  b.add("shelf", 504, 190, { w: 60, rot: 90 });
  // Hearth corner
  b.add("fireplace", 100, 320, { rot: 270 });
  b.add("rug", 140, 320, { w: 100, h: 60, rot: 90 });
  b.add("armchair", 160, 295, { rot: 90 });
  b.add("armchair", 160, 345, { rot: 90 });
  // Tables
  roundSet(b, 200, 170);
  roundSet(b, 320, 170);
  roundSet(b, 300, 330);
  roundSet(b, 410, 400);
  b.add("table", 260, 470, { w: 120, h: 40 });
  b.add("bench", 260, 432, { w: 110 });
  b.add("bench", 260, 508, { w: 110 });
  b.add("barrel", 480, 530);
  // Kitchen
  b.add("fireplace", 556, 98);
  b.add("stove", 600, 104);
  b.add("stove", 630, 104);
  b.add("counter", 700, 104, { w: 80 });
  b.add("table", 640, 200, { w: 100, h: 44 });
  b.add("sink", 740, 250, { rot: 90 });
  // Storeroom
  b.grid("barrel", 660, 330, 4, 2, 25, 25);
  b.add("crate", 560, 410);
  b.add("crate", 585, 410);
  b.add("shelf", 700, 422);
  b.add("trapdoor", 560, 350);
  // Stairs
  b.add("stairs", 680, 500, { rot: 90 });
  b.add("barrel", 560, 470);

  // ── Upstairs ──
  b.floor("Upstairs");
  const top = (x0: number, w: number, name: string) => {
    const x1 = x0 + w;
    b.room(x0, 80, w, 200, name);
    b.add("bed", x0 + 60, 135);
    b.add("chest", x0 + 60, 196);
    b.add("desk", x1 - 50, 104);
    b.add("chair", x1 - 50, 132, { rot: 180 });
    b.door(x1 - 50, 280, 0);
  };
  const bottom = (x0: number, name: string) => {
    const x1 = x0 + 220;
    b.room(x0, 360, 220, 200, name);
    b.add("bed", x0 + 60, 505, { rot: 180 });
    b.add("chest", x0 + 60, 444, { rot: 180 });
    b.add("desk", x1 - 50, 536, { rot: 180 });
    b.add("chair", x1 - 50, 508);
    b.door(x1 - 50, 360, 180);
    b.window(x0 + 110, 560, 180, { w: 40, thickness: OUTER_WALL });
  };
  top(80, 220, "Guest room 1");
  top(300, 220, "Guest room 2");
  top(520, 240, "Guest room 3");
  b.room(80, 280, 680, 80, "Corridor");
  bottom(80, "Guest room 4");
  bottom(300, "Guest room 5");
  b.room(520, 360, 240, 200, "Landing");
  shell();
  b.window(190, 80, 0, { w: 40, thickness: OUTER_WALL });
  b.window(410, 80, 0, { w: 40, thickness: OUTER_WALL });
  b.window(635, 80, 0, { w: 40, thickness: OUTER_WALL });
  b.window(80, 180, 90, { w: 48, thickness: OUTER_WALL });
  b.window(760, 180, 90, { w: 48, thickness: OUTER_WALL });
  b.window(80, 460, 90, { w: 48, thickness: OUTER_WALL });
  b.window(80, 320, 90, { w: 40, thickness: OUTER_WALL });
  b.window(760, 500, 90, { w: 48, thickness: OUTER_WALL });
  b.add("rug", 400, 320, { w: 300, h: 36, color: "#8f4e3a" });
  for (const x of [160, 360, 580]) b.add("torch", x, 344);
  b.door(640, 360, 0, { kind: "archway", w: 80 });
  b.add("stairs", 680, 500, { rot: 90 });
  b.add("railing", 680, 474);
  b.add("bench", 570, 440, { rot: 90 });
  b.add("plant", 560, 530);
  return b.build();
}

function dungeon(): IndoorPlanData {
  const b = new PlanBuilder({ width: 1200, height: 960, grid: 20, theme: "stone" });
  b.floor("Depths");
  const T = OUTER_WALL;
  /** Narrow passage: a zone with walls only along its two long sides (the chambers' walls close the ends). */
  const passage = (x: number, y: number, w: number, h: number, name: string) => {
    b.room(x, y, w, h, name, { walls: false });
    if (w > h) {
      b.wall([[x, y], [x + w, y]], { thickness: T });
      b.wall([[x, y + h], [x + w, y + h]], { thickness: T });
    } else {
      b.wall([[x, y], [x, y + h]], { thickness: T });
      b.wall([[x + w, y], [x + w, y + h]], { thickness: T });
    }
  };
  const arch = (x: number, y: number, rot: number) => b.door(x, y, rot, { kind: "archway", w: 48, thickness: T });

  // Entry hall: stairs up to the surface.
  b.room(80, 380, 200, 200, "Entry hall", { thickness: T });
  b.add("stairs", 140, 480, { rot: 270 });
  b.add("torch", 100, 400);
  b.add("torch", 100, 560);
  b.add("barrel", 250, 410);
  b.add("crate", 250, 550);

  // Shrine to the north.
  passage(150, 280, 60, 100, "Passage");
  b.poly(
    [
      [120, 100],
      [260, 100],
      [320, 190],
      [260, 280],
      [120, 280],
      [80, 190],
    ],
    "Shrine",
    { thickness: T },
  );
  arch(180, 280, 0);
  arch(180, 380, 0);
  b.add("altar", 190, 140);
  b.add("column", 140, 200);
  b.add("column", 240, 200);
  b.add("torch", 150, 130);
  b.add("torch", 230, 130);

  // Throne room (octagonal hall with two rows of pillars).
  passage(280, 450, 160, 60, "Passage");
  arch(280, 480, 90);
  b.add("torch", 360, 466);
  b.poly(
    [
      [500, 300],
      [740, 300],
      [800, 360],
      [800, 600],
      [740, 660],
      [500, 660],
      [440, 600],
      [440, 360],
    ],
    "Throne room",
    { thickness: T },
  );
  arch(440, 480, 90);
  b.add("rug", 620, 510, { w: 240, h: 44, rot: 90, color: "#7f1d1d" });
  b.add("throne", 620, 350);
  b.add("torch", 570, 340, { w: 16, h: 16 });
  b.add("torch", 670, 340, { w: 16, h: 16 });
  for (const x of [520, 720]) for (const y of [400, 480, 560]) b.add("column", x, y);
  b.add("chest", 530, 620);
  b.add("chest", 710, 620);

  // Crypt to the east.
  passage(800, 450, 120, 60, "Passage");
  arch(800, 480, 90);
  b.add("torch", 860, 494);
  b.poly(
    [
      [920, 360],
      [1040, 320],
      [1120, 400],
      [1120, 600],
      [1040, 660],
      [920, 620],
    ],
    "Crypt",
    { thickness: T },
  );
  arch(920, 480, 90);
  for (const x of [990, 1050]) for (const y of [440, 540]) b.add("sarcophagus", x, y);
  b.add("altar", 1090, 490, { rot: 90 });
  b.add("torch", 950, 400);
  b.add("torch", 950, 580);

  // Vault to the south, with a trapdoor to something deeper.
  passage(590, 660, 60, 80, "Passage");
  arch(620, 660, 0);
  b.room(480, 740, 280, 140, "Vault", { thickness: T });
  arch(620, 740, 0);
  for (const x of [530, 580, 660, 710]) b.add("chest", x, 850);
  b.add("trapdoor", 520, 780);
  b.add("crate", 715, 780);
  b.add("barrel", 740, 780);
  b.add("torch", 500, 760);
  return b.build();
}

function starshipDeck(): IndoorPlanData {
  const b = new PlanBuilder({ width: 1300, height: 580, grid: 20, theme: "night" });
  b.floor("Deck 2");
  const slide = (x: number, y: number) => b.door(x, y, 0, { kind: "sliding-door", w: 40 });
  const lock = (x: number, y: number, rot: number) => b.door(x, y, rot, { kind: "airlock", thickness: 10 });

  b.room(300, 240, 700, 80, "Corridor");
  // Engineering (stern)
  b.poly(
    [
      [300, 100],
      [300, 460],
      [160, 460],
      [80, 380],
      [80, 180],
      [160, 100],
    ],
    "Engineering",
    { thickness: OUTER_WALL },
  );
  lock(300, 280, 270);
  b.add("reactor", 180, 280);
  b.add("console", 230, 124);
  b.add("chair", 230, 150, { rot: 180 });
  b.add("console", 230, 436, { rot: 180 });
  b.add("chair", 230, 410);
  b.add("crate", 120, 370);
  b.add("crate", 120, 190);

  // Upper row
  b.room(300, 80, 160, 160, "Cargo hold");
  b.grid("crate", 330, 110, 3, 1, 30, 0);
  b.row("crate", 330, 140, 2, 30, 0);
  b.row("barrel", 440, 110, 2, 0, 30);
  slide(420, 240);
  const quarters = (x0: number, name: string) => {
    b.room(x0, 80, 200, 160, name);
    b.row("bunk-bed", x0 + 40, 140, 3, 50, 0);
    b.add("locker", x0 + 182, 160, { w: 72, rot: 90 });
    slide(x0 + 100, 240);
  };
  quarters(460, "Crew quarters A");
  quarters(660, "Crew quarters B");
  b.room(860, 80, 140, 160, "Captain's cabin");
  b.add("bed", 900, 140);
  b.add("desk", 965, 104);
  b.add("chair", 965, 132, { rot: 180 });
  slide(940, 240);

  // Lower row
  b.room(300, 320, 120, 180, "Airlock");
  lock(360, 320, 0);
  lock(360, 500, 0);
  b.add("locker", 318, 410, { w: 72, rot: 90 });
  b.room(420, 320, 260, 180, "Medbay");
  slide(550, 320);
  b.row("cryo-pod", 470, 440, 3, 50, 0);
  b.add("bed", 640, 420, { color: "#e2e8f0" });
  b.add("console", 470, 350);
  b.add("chair", 470, 376, { rot: 180 });
  b.room(680, 320, 200, 180, "Mess");
  slide(740, 320);
  b.add("table", 770, 410, { w: 120, h: 44 });
  b.add("bench", 770, 372, { w: 100 });
  b.add("bench", 770, 448, { w: 100 });
  b.add("counter", 860, 410, { w: 100, rot: 90 });
  b.room(880, 320, 120, 180, "Storage");
  slide(930, 320);
  b.add("shelf", 982, 410, { w: 100, rot: 90 });
  b.row("crate", 910, 470, 2, 25, 0);

  // Bridge (bow)
  b.poly(
    [
      [1000, 120],
      [1120, 140],
      [1220, 220],
      [1220, 340],
      [1120, 420],
      [1000, 440],
    ],
    "Bridge",
    { thickness: OUTER_WALL },
  );
  lock(1000, 280, 90);
  b.window(1220, 280, 90, { w: 60, thickness: OUTER_WALL });
  b.add("holo-table", 1080, 280);
  b.add("console", 1180, 280, { rot: 90 });
  b.add("chair", 1152, 280, { rot: 270 });
  b.add("console", 1060, 170);
  b.add("chair", 1060, 196, { rot: 180 });
  b.add("console", 1060, 390, { rot: 180 });
  b.add("chair", 1060, 364);
  b.add("console", 1146, 189, { rot: 39 });
  b.add("chair", 1130, 209, { rot: 219 });
  b.add("console", 1146, 371, { rot: 141 });
  b.add("chair", 1130, 351, { rot: 321 });
  return b.build();
}

export const INDOOR_TEMPLATES: IndoorTemplate[] = [
  {
    id: "classroom",
    name: "Classroom",
    blurb: "A single classroom: board, teacher's desk, twenty student desks, lockers and a row of windows.",
    genres: ["School", "Modern"],
    build: classroom,
  },
  {
    id: "school-hallway",
    name: "School hallway",
    blurb: "A locker-lined corridor with four classrooms, restrooms, a staff room and a stairwell.",
    genres: ["School"],
    build: schoolHallway,
  },
  {
    id: "school-rooftop",
    name: "School rooftop",
    blurb: "A railed roof deck with a stairwell hut, water tank, rooftop units and a lunch spot.",
    genres: ["School", "Modern"],
    build: schoolRooftop,
  },
  {
    id: "cafe",
    name: "Café",
    blurb: "A corner café: service counter with stools, round tables, kitchen, storage and a restroom.",
    genres: ["Modern"],
    build: cafe,
  },
  {
    id: "apartment",
    name: "Apartment",
    blurb: "A one-bedroom flat with entry hall, living room, kitchen, bathroom and a small study.",
    genres: ["Modern"],
    build: apartment,
  },
  {
    id: "house",
    name: "Two-storey house",
    blurb: "A family house over two floors: living, kitchen and study below; three bedrooms and a bathroom upstairs.",
    genres: ["Modern"],
    build: house,
  },
  {
    id: "office-floor",
    name: "Office floor",
    blurb: "An open-plan office level with desk pods, two meeting rooms, reception, kitchenette and a lift core.",
    genres: ["Modern"],
    build: officeFloor,
  },
  {
    id: "tavern",
    name: "Tavern",
    blurb: "A roadside inn: bar, hearth and tables in the common room, kitchen and storeroom behind, guest rooms upstairs.",
    genres: ["Fantasy"],
    build: tavern,
  },
  {
    id: "dungeon",
    name: "Dungeon",
    blurb: "Stone chambers linked by narrow passages: an entry hall, shrine, pillared throne room, crypt and a trapdoor vault.",
    genres: ["Fantasy", "Horror"],
    build: dungeon,
  },
  {
    id: "spaceship-deck",
    name: "Starship deck",
    blurb: "One deck of a small starship: bridge, crew quarters, medbay with cryo pods, mess, cargo and a reactor room.",
    genres: ["Sci-Fi"],
    build: starshipDeck,
  },
];
