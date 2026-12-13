// Trade Routes simulation — deterministic daily supply/demand model (pure, isomorphic).

export interface Good {
  id: string;
  name: string;
  icon: string;
  basePrice: number;
  color: string;
  /** Production multiplier per season (Spring, Summer, Autumn, Winter). */
  seasonality?: [number, number, number, number];
}

export interface Market {
  id: string;
  name: string;
  x: number;
  y: number;
  cardId?: string | null;
  /** Starting stock per good. */
  stock: Record<string, number>;
  /** Units produced per day. */
  supply: Record<string, number>;
  /** Units consumed per day. */
  demand: Record<string, number>;
  hidden?: boolean;
}

export interface Route {
  id: string;
  source: string;
  target: string;
  /** Travel time in days. */
  days: number;
  /** Chance (0–1) a caravan is lost. */
  risk: number;
  /** Max units per good per day. */
  capacity: number;
}

export interface Shipment {
  id: string;
  routeId: string;
  from: string;
  to: string;
  goodId: string;
  qty: number;
  departed: number;
  arrives: number;
  lost: boolean;
}

export interface SimState {
  t: number;
  stock: Record<string, Record<string, number>>;
  shipments: Shipment[];
  history: Record<string, Record<string, number[]>>;
  delivered: number;
  lost: number;
}

export const DAYS_PER_MONTH = 30;
export const MONTHS_PER_YEAR = 12;
export const SEASONS = ["Spring", "Summer", "Autumn", "Winter"] as const;
const HISTORY = 180;

export function clock(t: number) {
  const month = Math.floor(t / DAYS_PER_MONTH) % MONTHS_PER_YEAR;
  return {
    year: Math.floor(t / (DAYS_PER_MONTH * MONTHS_PER_YEAR)) + 1,
    month: month + 1,
    day: t % DAYS_PER_MONTH,
    season: SEASONS[Math.floor(month / 3)],
    seasonIndex: Math.floor(month / 3),
  };
}

/** Deterministic 0..1 from a string (everyone sees the same caravans lost). */
function hash01(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

export function priceOf(good: Good, stock: number, demand: number) {
  const target = Math.max(6, demand * 12);
  const ratio = (target + 5) / (Math.max(0, stock) + 5);
  return Math.max(0.01, good.basePrice * Math.pow(Math.min(5, Math.max(0.2, ratio)), 0.7));
}

export function initSim(markets: Market[], goods: Good[]): SimState {
  const stock: SimState["stock"] = {};
  const history: SimState["history"] = {};
  for (const m of markets) {
    stock[m.id] = {};
    history[m.id] = {};
    for (const g of goods) {
      stock[m.id][g.id] = m.stock?.[g.id] ?? 20;
      history[m.id][g.id] = [priceOf(g, stock[m.id][g.id], m.demand?.[g.id] ?? 0)];
    }
  }
  return { t: 0, stock, shipments: [], history, delivered: 0, lost: 0 };
}

export function step(prev: SimState, markets: Market[], routes: Route[], goods: Good[]): SimState {
  const t = prev.t + 1;
  const { seasonIndex } = clock(prev.t);
  const byId = new Map(markets.map((m) => [m.id, m]));
  const stock: SimState["stock"] = {};
  for (const m of markets) {
    stock[m.id] = { ...(prev.stock[m.id] ?? {}) };
    for (const g of goods) if (stock[m.id][g.id] === undefined) stock[m.id][g.id] = m.stock?.[g.id] ?? 20;
  }

  // 1. Production & consumption.
  for (const m of markets) {
    for (const g of goods) {
      const mult = g.seasonality?.[seasonIndex] ?? 1;
      let s = stock[m.id][g.id] + (m.supply?.[g.id] ?? 0) * mult;
      s -= Math.min(s, m.demand?.[g.id] ?? 0);
      stock[m.id][g.id] = Math.min(9999, s);
    }
  }

  // 2. Arrivals.
  let delivered = prev.delivered;
  let lost = prev.lost;
  const shipments: Shipment[] = [];
  for (const sh of prev.shipments) {
    if (sh.arrives > t) {
      shipments.push(sh);
      continue;
    }
    if (!byId.has(sh.to)) continue;
    if (sh.lost) lost += sh.qty;
    else {
      stock[sh.to][sh.goodId] = (stock[sh.to][sh.goodId] ?? 0) + sh.qty;
      delivered += sh.qty;
    }
  }

  // 3. Traders: buy low, sell high, if the margin beats distance and risk.
  const price = (mid: string, g: Good) => priceOf(g, stock[mid][g.id], byId.get(mid)?.demand?.[g.id] ?? 0);
  for (const r of routes) {
    if (!byId.has(r.source) || !byId.has(r.target)) continue;
    for (const [from, to] of [
      [r.source, r.target],
      [r.target, r.source],
    ]) {
      for (const g of goods) {
        const pFrom = price(from, g);
        const pTo = price(to, g);
        const margin = 1.12 + r.risk * 1.5 + r.days * 0.01;
        if (pTo <= pFrom * margin || stock[from][g.id] < 3) continue;
        const qty = Math.min(Math.max(1, r.capacity), Math.floor(stock[from][g.id] * 0.25));
        if (qty < 1) continue;
        stock[from][g.id] -= qty;
        shipments.push({
          id: `${r.id}:${g.id}:${from}:${t}`,
          routeId: r.id,
          from,
          to,
          goodId: g.id,
          qty,
          departed: t,
          arrives: t + Math.max(1, Math.round(r.days)),
          lost: hash01(`${r.id}|${g.id}|${from}|${t}`) < r.risk,
        });
      }
    }
  }

  // 4. Price history.
  const history: SimState["history"] = {};
  for (const m of markets) {
    history[m.id] = {};
    for (const g of goods) {
      const h = (prev.history[m.id]?.[g.id] ?? []).concat(price(m.id, g));
      history[m.id][g.id] = h.length > HISTORY ? h.slice(h.length - HISTORY) : h;
    }
  }

  return { t, stock, shipments, history, delivered, lost };
}

/** Original example network. */
export function exampleNetwork(id: () => string) {
  const grain = { id: id(), name: "Grain", icon: "wheat", basePrice: 4, color: "#facc15", seasonality: [0.8, 1.3, 1.6, 0.3] as [number, number, number, number] };
  const salt = { id: id(), name: "Salt", icon: "gem", basePrice: 9, color: "#e5e7eb" };
  const iron = { id: id(), name: "Iron", icon: "pickaxe", basePrice: 14, color: "#94a3b8" };
  const wine = { id: id(), name: "Wine", icon: "wine", basePrice: 18, color: "#be185d", seasonality: [0.6, 0.8, 1.8, 0.8] as [number, number, number, number] };
  const goods: Good[] = [grain, salt, iron, wine];
  const m = (name: string, x: number, y: number, supply: Record<string, number>, demand: Record<string, number>): Market => ({
    id: id(),
    name,
    x,
    y,
    cardId: null,
    stock: Object.fromEntries(goods.map((g) => [g.id, supply[g.id] ? 40 : 10])),
    supply,
    demand,
  });
  const saltmere = m("Saltmere", 80, 420, { [salt.id]: 6 }, { [grain.id]: 3, [iron.id]: 1, [wine.id]: 1 });
  const kestrel = m("Kestrel Ford", 420, 240, { [grain.id]: 7 }, { [salt.id]: 2, [iron.id]: 1, [wine.id]: 1 });
  const ironhollow = m("Ironhollow", 780, 80, { [iron.id]: 4 }, { [grain.id]: 4, [salt.id]: 1, [wine.id]: 2 });
  const amberly = m("Amberly", 760, 470, { [wine.id]: 3, [grain.id]: 2 }, { [salt.id]: 2, [iron.id]: 2 });
  const markets = [saltmere, kestrel, ironhollow, amberly];
  const r = (a: Market, b: Market, days: number, risk: number): Route => ({ id: id(), source: a.id, target: b.id, days, risk, capacity: 5 });
  const routes = [r(saltmere, kestrel, 6, 0.02), r(kestrel, ironhollow, 9, 0.12), r(kestrel, amberly, 5, 0.03), r(amberly, ironhollow, 12, 0.2)];
  return { goods, markets, routes };
}
