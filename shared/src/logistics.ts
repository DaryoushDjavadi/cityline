import { cellCoords, cellIndex, DIRS, inBounds, ROAD_FLAG } from "./grid.ts";
import { WOOD_STOCK_MAX, lumberStatus } from "./lumber.ts";
const FOOD_STOCK_MAX = 120;
import { STEEL_STOCK_MAX, mineStatus } from "./mine.ts";
import { ServiceKind, Zone, type ApplyResult, type CityState } from "./types.ts";

export const MAX_DRIVERS_PER_DEPOT = 4;
export const DRIVER_HIRE_COST = 250;
export const DRIVER_UPKEEP = 12;
export const SUPPLY_BOOST_TICKS = 28;
export const SUPPLY_INCOME_BOOST = 0.18;
export const TRUCK_CELLS_PER_TICK = 1.15;

export type CargoKind = "wood" | "steel" | "food" | "goods";

export interface CargoMeta {
  id: CargoKind;
  name: string;
  unit: string;
  color: number;
  hex: string;
}

export const CARGO_INFO: Record<CargoKind, CargoMeta> = {
  wood: { id: "wood", name: "Holz", unit: "Holz", color: 0xa86f38, hex: "#a86f38" },
  steel: { id: "steel", name: "Stahl", unit: "Stahl", color: 0x627a92, hex: "#627a92" },
  food: { id: "food", name: "Lebensmittel", unit: "Nahrung", color: 0x6f9e42, hex: "#6f9e42" },
  goods: { id: "goods", name: "Waren", unit: "Waren", color: 0xc9683b, hex: "#c9683b" },
};

const CARGO_IDS: readonly CargoKind[] = ["wood", "steel", "food", "goods"];

const DRIVER_NAMES = [
  "Klara Weber",
  "Tom Berger",
  "Lukas Lindner",
  "Mina Kaya",
  "Jonas Brandt",
  "Hannah Scholz",
  "Mehmet Yilmaz",
  "Lena Hoffmann",
  "Felix Kranz",
  "Nora Seidel",
  "Paul Hartmann",
  "Ida Adler",
] as const;

export interface LogisticsDepot {
  cell: number;
  drivers: number;
  deliveries: number;
  earned: number;
}

export type TruckPhase = "to_pickup" | "to_dropoff" | "returning";

export interface LogisticsTruck {
  id: number;
  depotCell: number;
  driverName: string;
  plate: string;
  cargo: CargoKind;
  /** Currently loaded units (0 during empty pickup/return leg). */
  amount: number;
  /** Planned cargo units for this order. */
  plannedAmount: number;
  orderTitle: string;
  fromCell: number;
  toCell: number;
  fromLabel: string;
  toLabel: string;
  phase: TruckPhase;
  /** Connected road cell indices along current leg. */
  path: number[];
  /** Current float progress along path (0 .. path.length - 1). */
  step: number;
  payout: number;
  effectLabel: string;
}

export interface BuildingSupplyInfo {
  cell: number;
  lastTick: number;
  cargo: CargoKind;
  amount: number;
  untilTick: number;
  deliveries: number;
}

export interface DeliveryEvent {
  id: number;
  tick: number;
  cell: number;
  payout: number;
  cargo: CargoKind;
  bonusAmount: number;
  bonusUnit: string;
  toLabel: string;
}

export interface LogisticsState {
  nextTruckId: number;
  depots: LogisticsDepot[];
  trucks: LogisticsTruck[];
  supplied: Record<number, BuildingSupplyInfo>;
  totalDeliveries: number;
  totalEarned: number;
  /** Recent deliveries for crisp 3D/HUD popups (transient, max 10). */
  recentDeliveries?: DeliveryEvent[];
}

export function emptyLogistics(): LogisticsState {
  return {
    nextTruckId: 1,
    depots: [],
    trucks: [],
    supplied: {},
    totalDeliveries: 0,
    totalEarned: 0,
    recentDeliveries: [],
  };
}

const num = (v: unknown, fb = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : fb);
const str = (v: unknown, max = 80): string => (typeof v === "string" ? v.slice(0, max) : "");
const isCargo = (v: unknown): v is CargoKind => typeof v === "string" && (CARGO_IDS as readonly string[]).includes(v);
const isPhase = (v: unknown): v is TruckPhase => v === "to_pickup" || v === "to_dropoff" || v === "returning";

export function cloneLogistics(raw: unknown): LogisticsState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Partial<LogisticsState>;
  const depots: LogisticsDepot[] = Array.isArray(r.depots)
    ? r.depots
      .slice(0, 64)
      .filter((d): d is LogisticsDepot => !!d && typeof d === "object" && Number.isInteger(d.cell) && d.cell >= 0)
      .map((d) => ({
        cell: d.cell | 0,
        drivers: Math.max(0, Math.min(MAX_DRIVERS_PER_DEPOT, num(d.drivers) | 0)),
        deliveries: Math.max(0, num(d.deliveries) | 0),
        earned: Math.max(0, num(d.earned)),
      }))
    : [];
  const trucks: LogisticsTruck[] = Array.isArray(r.trucks)
    ? r.trucks
      .slice(0, 128)
      .filter((t): t is LogisticsTruck => !!t && typeof t === "object" && Number.isInteger(t.id) && Number.isInteger(t.depotCell))
      .map((t) => ({
        id: Math.max(1, num(t.id, 1) | 0),
        depotCell: Math.max(0, num(t.depotCell) | 0),
        driverName: str(t.driverName, 36) || "Fahrer",
        plate: str(t.plate, 16) || "CL-101",
        cargo: isCargo(t.cargo) ? t.cargo : "wood",
        amount: Math.max(0, Math.min(999, num(t.amount))),
        plannedAmount: Math.max(1, Math.min(999, num(t.plannedAmount, 6))),
        orderTitle: str(t.orderTitle, 48) || "Transport",
        fromCell: Math.max(0, num(t.fromCell) | 0),
        toCell: Math.max(0, num(t.toCell) | 0),
        fromLabel: str(t.fromLabel, 36) || "Betrieb",
        toLabel: str(t.toLabel, 36) || "Ziel",
        phase: isPhase(t.phase) ? t.phase : "to_pickup",
        path: Array.isArray(t.path)
          ? t.path.slice(0, 256).filter((c): c is number => Number.isInteger(c) && c >= 0)
          : [],
        step: Math.max(0, num(t.step)),
        payout: Math.max(0, num(t.payout)),
        effectLabel: str(t.effectLabel, 72),
      }))
    : [];
  const supplied: Record<number, BuildingSupplyInfo> = {};
  if (r.supplied && typeof r.supplied === "object") {
    let count = 0;
    for (const [k, v] of Object.entries(r.supplied)) {
      if (count >= 256) break;
      const cell = Number(k);
      if (!Number.isInteger(cell) || cell < 0 || !v || typeof v !== "object") continue;
      const info = v as Partial<BuildingSupplyInfo>;
      supplied[cell] = {
        cell,
        lastTick: num(info.lastTick) | 0,
        cargo: isCargo(info.cargo) ? info.cargo : "wood",
        amount: Math.max(0, num(info.amount)),
        untilTick: num(info.untilTick) | 0,
        deliveries: Math.max(0, num(info.deliveries) | 0),
      };
      count += 1;
    }
  }
  const recentDeliveries: DeliveryEvent[] = Array.isArray(r.recentDeliveries)
    ? r.recentDeliveries
      .slice(-10)
      .filter((e): e is DeliveryEvent => !!e && typeof e === "object" && Number.isInteger(e.id) && Number.isInteger(e.cell))
      .map((e) => ({
        id: Math.max(1, num(e.id, 1) | 0),
        tick: Math.max(0, num(e.tick) | 0),
        cell: Math.max(0, num(e.cell) | 0),
        payout: Math.max(0, num(e.payout)),
        cargo: isCargo(e.cargo) ? e.cargo : "wood",
        bonusAmount: Math.max(0, num(e.bonusAmount)),
        bonusUnit: str(e.bonusUnit, 24) || "Holz",
        toLabel: str(e.toLabel, 40) || "Betrieb",
      }))
    : [];
  return {
    nextTruckId: Math.max(1, num(r.nextTruckId, 1) | 0),
    depots,
    trucks,
    supplied,
    totalDeliveries: Math.max(0, num(r.totalDeliveries) | 0),
    totalEarned: Math.max(0, num(r.totalEarned)),
    recentDeliveries,
  };
}

export function logisticsOf(city: CityState): LogisticsState {
  return city.progress?.logistics ?? emptyLogistics();
}

export function ensureLogistics(city: CityState): LogisticsState {
  if (!city.progress) {
    // Lazily initialize minimal progress container if missing (e.g. unit tests or old saves).
    city.progress = {
      v: 1,
      seeded: false,
      rank: 0,
      ach: 0,
      event: null,
      nextEvent: city.tick + 360,
      effects: [],
      last: null,
      stats: { trade: 0, festivals: 0, storms: 0, events: 0, challenges: 0, mood: 0, happy: 0 },
      challenge: null,
    };
  }
  if (!city.progress.logistics) city.progress.logistics = emptyLogistics();
  return city.progress.logistics;
}

function isRoadCell(city: CityState, index: number): boolean {
  return index >= 0 && index < city.roads.length && (city.roads[index] & ROAD_FLAG) !== 0;
}

export function roadNeighbors(city: CityState, cell: number): number[] {
  const out: number[] = [];
  if (cell < 0 || cell >= city.width * city.height) return out;
  const { x, y } = cellCoords(city, cell);
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!inBounds(city, nx, ny)) continue;
    const next = cellIndex(city, nx, ny);
    if (isRoadCell(city, next)) out.push(next);
  }
  return out;
}

/** Shortest road path between any road cell adjacent to fromCell and any road cell adjacent to toCell. */
export function findRoadPath(city: CityState, fromCell: number, toCell: number): number[] | null {
  return pathTo(city, roadTree(roadTrees(city), city, fromCell), toCell);
}

/** Every road cell reachable from one building: one flood answers all "how far is it to …" at once. */
interface RoadTree {
  prev: Int16Array | Int32Array;
  /** Order of discovery + 1; 0 = not reachable. */
  order: Int16Array | Int32Array;
  /** Number of road cells up to here. */
  length: Int16Array | Int32Array;
}

const MAX_TREES = 64;
const treeMemo = new WeakMap<CityState, { roads: Uint8Array; trees: Map<number, RoadTree> }>();

/** Known floods of this city; thrown away as soon as a road changes. */
function roadTrees(city: CityState): Map<number, RoadTree> {
  const known = treeMemo.get(city);
  if (known && known.roads.length === city.roads.length) {
    let same = true;
    for (let i = 0; i < city.roads.length; i += 1) {
      if (known.roads[i] !== city.roads[i]) {
        same = false;
        break;
      }
    }
    if (same) return known.trees;
  }
  const trees = new Map<number, RoadTree>();
  treeMemo.set(city, { roads: city.roads.slice(), trees });
  return trees;
}

function roadTree(trees: Map<number, RoadTree>, city: CityState, fromCell: number): RoadTree {
  const known = trees.get(fromCell);
  if (known) return known;
  const total = city.width * city.height;
  const Numbers = total < 32_767 ? Int16Array : Int32Array;
  const tree: RoadTree = { prev: new Numbers(total).fill(-1), order: new Numbers(total), length: new Numbers(total) };
  const queue: number[] = [];
  const visit = (cell: number, from: number): void => {
    if (tree.order[cell] !== 0) return;
    queue.push(cell);
    tree.order[cell] = queue.length;
    tree.prev[cell] = from;
    tree.length[cell] = from < 0 ? 1 : tree.length[from]! + 1;
  };
  for (const start of roadNeighbors(city, fromCell)) visit(start, -1);
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head]!;
    const { x, y } = cellCoords(city, cur);
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (!inBounds(city, nx, ny)) continue;
      const next = cellIndex(city, nx, ny);
      if (isRoadCell(city, next)) visit(next, cur);
    }
  }
  if (trees.size >= MAX_TREES) trees.clear();
  trees.set(fromCell, tree);
  return tree;
}

/** The road cell in front of `toCell` that the flood reached first, or -1. */
function arrival(city: CityState, tree: RoadTree, toCell: number): number {
  let best = -1;
  for (const goal of roadNeighbors(city, toCell)) {
    const order = tree.order[goal]!;
    if (order > 0 && (best < 0 || order < tree.order[best]!)) best = goal;
  }
  return best;
}

function pathTo(city: CityState, tree: RoadTree, toCell: number): number[] | null {
  let cur = arrival(city, tree, toCell);
  if (cur < 0) return null;
  const path: number[] = [];
  for (; cur >= 0; cur = tree.prev[cur]!) path.push(cur);
  return path.reverse();
}

/** Human-readable German label for a building cell on a logistics route. */
export function buildingLabel(city: CityState, cell: number): string {
  const svc = city.services[cell];
  if (svc === ServiceKind.Logistics) return "Spedition";
  if (svc === ServiceKind.Harbor) return "Hafen";
  if (svc === ServiceKind.Airport) return "Flughafen";
  if (svc === ServiceKind.Tierpark) return "Erlebnispark";
  const zone = city.zones[cell];
  const level = city.levels[cell];
  if (zone === Zone.Lumber) return lumberStatus(city, cell)?.sawmill ? "Sägewerk" : "Holzfällerhütte";
  if (zone === Zone.Farm) return "Bauernhof";
  if (zone === Zone.Mine) return mineStatus(city, cell)?.furnace ? "Bergwerk & Ofen" : "Bergwerk";
  if (zone === Zone.Industrial) return level >= 5 ? "Industrieanlage" : level >= 3 ? "Fabrik" : "Werkstatt";
  if (zone === Zone.Commercial) return level >= 5 ? "Kaufhaus" : level >= 3 ? "Bürohaus" : "Laden";
  return "Betrieb";
}

interface CandidateOrder {
  cargo: CargoKind;
  amount: number;
  orderTitle: string;
  fromCell: number;
  toCell: number;
  fromLabel: string;
  toLabel: string;
  payout: number;
  effectLabel: string;
  pathToPickup: number[];
  score: number;
}

function isProducerCell(city: CityState, cell: number): CargoKind | null {
  if (city.levels[cell] <= 0) return null;
  const z = city.zones[cell];
  if (z === Zone.Lumber) return "wood";
  // Stahl-LKW nur mit Schmelzofen: Erz allein ist noch kein Stahl.
  if (z === Zone.Mine) return mineStatus(city, cell)?.furnace ? "steel" : null;
  if (z === Zone.Farm) return "food";
  if (z === Zone.Industrial) return "goods";
  return null;
}

function collectConsumers(city: CityState, cargo: CargoKind, depotCell: number): { cell: number; priority: number; payout: number; effectLabel: string; orderTitle: string }[] {
  const list: { cell: number; priority: number; payout: number; effectLabel: string; orderTitle: string }[] = [];
  const count = city.width * city.height;
  for (let i = 0; i < count; i += 1) {
    const svc = city.services[i];
    const z = city.zones[i];
    const lvl = city.levels[i];
    if (cargo === "wood") {
      if (z === Zone.Industrial && lvl > 0) {
        list.push({ cell: i, priority: 30, payout: 160, effectLabel: "+160 € · +3 Holz · +18 % Fabrik-Bonus", orderTitle: "Holz-Lieferung" });
      } else if (svc === ServiceKind.Harbor || svc === ServiceKind.Airport) {
        list.push({ cell: i, priority: 22, payout: 210, effectLabel: "+210 € Export-Erlös", orderTitle: "Holz-Export" });
      }
    } else if (cargo === "steel") {
      if (z === Zone.Industrial && lvl > 0) {
        list.push({ cell: i, priority: 32, payout: 220, effectLabel: "+220 € · +3 Stahl · +18 % Fabrik-Bonus", orderTitle: "Stahl-Transport" });
      } else if (svc === ServiceKind.Tierpark) {
        list.push({ cell: i, priority: 28, payout: 240, effectLabel: "+240 € · +4 Stahl für den Park", orderTitle: "Achterbahn-Stahl" });
      } else if (svc === ServiceKind.Harbor || svc === ServiceKind.Airport) {
        list.push({ cell: i, priority: 20, payout: 260, effectLabel: "+260 € Stahl-Export", orderTitle: "Stahl-Export" });
      }
    } else if (cargo === "food") {
      if (z === Zone.Commercial && lvl > 0) {
        list.push({ cell: i, priority: 30, payout: 175, effectLabel: "+175 € · +3 Nahrung · +18 % Gewerbe-Bonus", orderTitle: "Ernte-Lieferung" });
      } else if (svc === ServiceKind.Harbor || svc === ServiceKind.Airport) {
        list.push({ cell: i, priority: 20, payout: 195, effectLabel: "+195 € Lebensmittel-Export", orderTitle: "Ernte-Export" });
      }
    } else if (cargo === "goods") {
      if (z === Zone.Commercial && lvl > 0) {
        list.push({ cell: i, priority: 32, payout: 210, effectLabel: "+210 € · +18 % Gewerbe-Umsatz", orderTitle: "Waren-Lieferung" });
      } else if (svc === ServiceKind.Harbor || svc === ServiceKind.Airport) {
        list.push({ cell: i, priority: 26, payout: 260, effectLabel: "+260 € Waren-Export", orderTitle: "Waren-Export" });
      } else if (svc === ServiceKind.Tierpark) {
        list.push({ cell: i, priority: 18, payout: 200, effectLabel: "+200 € · +2 Stahl Park-Nachschub", orderTitle: "Park-Belieferung" });
      }
    }
  }
  // Fallback to depot warehouse so early towns with only 1 producer + Spedition still have live trucks.
  if (list.length === 0) {
    if (cargo === "wood") {
      list.push({ cell: depotCell, priority: 10, payout: 95, effectLabel: "+95 € · +4 Holz ins Stadtlager", orderTitle: "Holz-Abholung" });
    } else if (cargo === "steel") {
      list.push({ cell: depotCell, priority: 10, payout: 120, effectLabel: "+120 € · +2 Stahl ins Stadtlager", orderTitle: "Stahl-Abholung" });
    } else if (cargo === "food") {
      list.push({ cell: depotCell, priority: 10, payout: 90, effectLabel: "+90 € · +4 Nahrung ins Stadtlager", orderTitle: "Ernte-Abholung" });
    } else {
      list.push({ cell: depotCell, priority: 10, payout: 115, effectLabel: "+115 € · +2 Waren ins Lager", orderTitle: "Waren-Abholung" });
    }
  }
  return list;
}

function cargoAmountFor(city: CityState, fromCell: number, cargo: CargoKind): number {
  if (cargo === "wood") return lumberStatus(city, fromCell)?.sawmill ? 10 : 6;
  if (cargo === "steel") return mineStatus(city, fromCell)?.furnace ? 8 : 5;
  if (cargo === "food") return 10;
  return city.levels[fromCell] >= 3 ? 12 : 8;
}

function pickOrderForDepot(
  city: CityState,
  depotCell: number,
  startCell: number,
  state: LogisticsState,
): CandidateOrder | null {
  if (roadNeighbors(city, startCell).length === 0) return null;
  const count = city.width * city.height;
  const busySources = new Set(state.trucks.map((t) => t.fromCell));
  const busyTargets = new Set(state.trucks.map((t) => t.toCell));

  const producers: { cell: number; cargo: CargoKind }[] = [];
  for (let i = 0; i < count; i += 1) {
    const cargo = isProducerCell(city, i);
    if (cargo && roadNeighbors(city, i).length > 0) producers.push({ cell: i, cargo });
  }
  if (producers.length === 0) return null;

  let best: CandidateOrder | null = null;
  const trees = roadTrees(city);
  const fromStart = roadTree(trees, city, startCell);
  const wanted = new Map<CargoKind, ReturnType<typeof collectConsumers>>();
  for (const prod of producers) {
    const pickup = arrival(city, fromStart, prod.cell);
    if (pickup < 0) continue;
    const pickupLength = fromStart.length[pickup]!;
    const fromProducer = roadTree(trees, city, prod.cell);
    let consumers = wanted.get(prod.cargo);
    if (!consumers) wanted.set(prod.cargo, (consumers = collectConsumers(city, prod.cargo, depotCell)));
    for (const cons of consumers) {
      if (cons.cell === prod.cell) continue;
      const target = arrival(city, fromProducer, cons.cell);
      if (target < 0) continue;
      // Score prefers variety (not already served), unboosted targets, and shorter routes.
      let score = cons.priority;
      if (!busySources.has(prod.cell)) score += 14;
      if (!busyTargets.has(cons.cell)) score += 12;
      const sup = state.supplied[cons.cell];
      if (!sup || sup.untilTick < city.tick) score += 10;
      score -= (pickupLength + fromProducer.length[target]!) * 0.25;
      // Small deterministic tie-breaker per tick + truck counter so orders rotate naturally.
      score += ((prod.cell * 17 + cons.cell * 31 + state.nextTruckId * 13 + city.tick) % 7) * 0.5;
      if (!best || score > best.score) {
        best = {
          cargo: prod.cargo,
          amount: cargoAmountFor(city, prod.cell, prod.cargo),
          orderTitle: cons.orderTitle,
          fromCell: prod.cell,
          toCell: cons.cell,
          fromLabel: buildingLabel(city, prod.cell),
          toLabel: buildingLabel(city, cons.cell),
          payout: cons.payout,
          effectLabel: cons.effectLabel,
          pathToPickup: [],
          score,
        };
      }
    }
  }
  if (best) best.pathToPickup = pathTo(city, fromStart, best.fromCell) ?? [];
  return best;
}

export function syncLogisticsDepots(city: CityState): LogisticsState | null {
  const hasAny = city.services.includes(ServiceKind.Logistics);
  if (!hasAny && !city.progress?.logistics) return null;
  const state = ensureLogistics(city);
  const present = new Set<number>();
  for (let i = city.services.indexOf(ServiceKind.Logistics); i >= 0; i = city.services.indexOf(ServiceKind.Logistics, i + 1)) {
    present.add(i);
    if (!state.depots.some((d) => d.cell === i)) {
      state.depots.push({ cell: i, drivers: 0, deliveries: 0, earned: 0 });
    }
  }
  if (state.depots.length > present.size) {
    state.depots = state.depots.filter((d) => present.has(d.cell));
    state.trucks = state.trucks.filter((t) => present.has(t.depotCell));
  }
  return state;
}

export function registerLogisticsDepot(city: CityState, cell: number): void {
  const state = ensureLogistics(city);
  if (!state.depots.some((d) => d.cell === cell)) {
    state.depots.push({ cell, drivers: 0, deliveries: 0, earned: 0 });
  }
}

export function removeLogisticsDepot(city: CityState, cell: number): void {
  const state = city.progress?.logistics;
  if (!state) return;
  state.depots = state.depots.filter((d) => d.cell !== cell);
  state.trucks = state.trucks.filter((t) => t.depotCell !== cell);
}

export function moveLogisticsDepot(city: CityState, from: number, to: number): void {
  const state = city.progress?.logistics;
  if (!state) return;
  for (const d of state.depots) {
    if (d.cell === from) d.cell = to;
  }
  for (const t of state.trucks) {
    if (t.depotCell === from) t.depotCell = to;
    if (t.fromCell === from) t.fromCell = to;
    if (t.toCell === from) t.toCell = to;
  }
  if (state.supplied[from]) {
    state.supplied[to] = { ...state.supplied[from], cell: to };
    delete state.supplied[from];
  }
}

function dispatchDepotTrucks(city: CityState, state: LogisticsState, depot: LogisticsDepot): void {
  if (depot.drivers <= 0) return;
  let active = state.trucks.filter((t) => t.depotCell === depot.cell).length;
  while (active < depot.drivers) {
    const order = pickOrderForDepot(city, depot.cell, depot.cell, state);
    if (!order) break;
    const id = state.nextTruckId++;
    const driverName = DRIVER_NAMES[(id - 1) % DRIVER_NAMES.length];
    const plate = `CL-${100 + ((id * 7) % 899)}`;
    state.trucks.push({
      id,
      depotCell: depot.cell,
      driverName,
      plate,
      cargo: order.cargo,
      amount: 0,
      plannedAmount: order.amount,
      orderTitle: order.orderTitle,
      fromCell: order.fromCell,
      toCell: order.toCell,
      fromLabel: order.fromLabel,
      toLabel: order.toLabel,
      phase: "to_pickup",
      path: order.pathToPickup,
      step: 0,
      payout: order.payout,
      effectLabel: order.effectLabel,
    });
    active += 1;
  }
}

export function applyLogisticsCommand(
  city: CityState,
  index: number,
  action: "hire" | "fire",
): ApplyResult {
  if (index < 0 || index >= city.services.length || city.services[index] !== ServiceKind.Logistics) {
    return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [index] };
  }
  const state = ensureLogistics(city);
  let depot = state.depots.find((d) => d.cell === index);
  if (!depot) {
    depot = { cell: index, drivers: 0, deliveries: 0, earned: 0 };
    state.depots.push(depot);
  }
  if (action === "hire") {
    if (depot.drivers >= MAX_DRIVERS_PER_DEPOT) {
      return { ok: false, reason: "max_drivers", spent: 0, applied: [], rejected: [index] };
    }
    if (city.funds < DRIVER_HIRE_COST) {
      return { ok: false, reason: "funds", spent: 0, applied: [], rejected: [index] };
    }
    city.funds -= DRIVER_HIRE_COST;
    depot.drivers += 1;
    dispatchDepotTrucks(city, state, depot);
    city.revision += 1;
    return { ok: true, spent: DRIVER_HIRE_COST, applied: [index], rejected: [] };
  }
  if (action === "fire") {
    if (depot.drivers <= 0) {
      return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [index] };
    }
    depot.drivers -= 1;
    // Remove excess trucks for this depot.
    let kept = 0;
    state.trucks = state.trucks.filter((t) => {
      if (t.depotCell !== depot.cell) return true;
      if (kept < depot.drivers) {
        kept += 1;
        return true;
      }
      return false;
    });
    city.revision += 1;
    return { ok: true, spent: 0, applied: [index], rejected: [] };
  }
  return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [index] };
}

function settleDelivery(city: CityState, state: LogisticsState, truck: LogisticsTruck): void {
  city.funds = Math.min(50_000_000, city.funds + truck.payout);
  const depot = state.depots.find((d) => d.cell === truck.depotCell);
  if (depot) {
    depot.deliveries += 1;
    depot.earned += truck.payout;
  }
  state.totalDeliveries += 1;
  state.totalEarned += truck.payout;

  // Resource bonuses aligned with cargo & target.
  let bonusAmount = 0;
  let bonusUnit = CARGO_INFO[truck.cargo].unit;
  if (truck.cargo === "wood") {
    bonusAmount = truck.toCell === truck.depotCell ? 4 : 3;
    city.wood = Math.min(WOOD_STOCK_MAX, (city.wood ?? 0) + bonusAmount);
  } else if (truck.cargo === "steel") {
    bonusAmount = city.services[truck.toCell] === ServiceKind.Tierpark ? 4 : truck.toCell === truck.depotCell ? 2 : 3;
    city.steel = Math.min(STEEL_STOCK_MAX, (city.steel ?? 0) + bonusAmount);
  } else if (truck.cargo === "food") {
    bonusAmount = truck.toCell === truck.depotCell ? 4 : 3;
    city.food = Math.min(FOOD_STOCK_MAX, city.food + bonusAmount);
  } else if (truck.cargo === "goods") {
    if (city.services[truck.toCell] === ServiceKind.Tierpark) {
      bonusAmount = 2;
      bonusUnit = "Stahl";
      city.steel = Math.min(STEEL_STOCK_MAX, (city.steel ?? 0) + bonusAmount);
    } else if (city.progress?.orders) {
      bonusAmount = 2;
      bonusUnit = "Waren";
      city.progress.orders.goods = Math.min(9999, city.progress.orders.goods + bonusAmount);
    }
  }
  const events = (state.recentDeliveries ??= []);
  events.push({
    id: state.totalDeliveries,
    tick: city.tick,
    cell: truck.toCell,
    payout: truck.payout,
    cargo: truck.cargo,
    bonusAmount,
    bonusUnit,
    toLabel: truck.toLabel,
  });
  if (events.length > 10) events.splice(0, events.length - 10);

  // Mark both consumer and producer as recently serviced by Spedition.
  const untilTick = city.tick + SUPPLY_BOOST_TICKS;
  for (const cell of [truck.toCell, truck.fromCell]) {
    const prev = state.supplied[cell];
    state.supplied[cell] = {
      cell,
      lastTick: city.tick,
      cargo: truck.cargo,
      amount: truck.amount || truck.plannedAmount,
      untilTick,
      deliveries: (prev?.deliveries ?? 0) + 1,
    };
  }
}

export function stepLogistics(city: CityState): void {
  const state = syncLogisticsDepots(city);
  if (!state) return;

  const remaining: LogisticsTruck[] = [];
  for (const truck of state.trucks) {
    const depot = state.depots.find((d) => d.cell === truck.depotCell);
    if (!depot || depot.drivers <= 0) continue;

    if (truck.path.length === 0) {
      // 0.209.1: a truck already out on the road must not vanish just because its path was cleared.
      const back = findRoadPath(city, truck.fromCell, truck.depotCell);
      if (!back || back.length === 0) {
        remaining.push(truck);
        continue;
      }
      truck.phase = "returning";
      truck.path = back;
      truck.step = 0;
      truck.amount = 0;
    }

    const maxStep = Math.max(0, truck.path.length - 1);
    truck.step = Math.min(maxStep, truck.step + TRUCK_CELLS_PER_TICK);

    if (truck.step >= maxStep) {
      if (truck.phase === "to_pickup") {
        // Arrived at producer: load cargo and drive to dropoff.
        const nextPath = findRoadPath(city, truck.fromCell, truck.toCell);
        if (nextPath && nextPath.length > 0) {
          truck.amount = truck.plannedAmount;
          truck.phase = "to_dropoff";
          truck.path = nextPath;
          truck.step = 0;
          remaining.push(truck);
        } else {
          // Road broken: return to depot, or stay put instead of despawning mid-road.
          const ret = findRoadPath(city, truck.fromCell, truck.depotCell);
          if (ret) {
            truck.amount = 0;
            truck.phase = "returning";
            truck.path = ret;
            truck.step = 0;
          }
          remaining.push(truck);
        }
      } else if (truck.phase === "to_dropoff") {
        // Arrived at consumer: deliver cargo!
        settleDelivery(city, state, truck);
        // Immediately look for next order starting from current dropoff cell.
        const nextOrder = pickOrderForDepot(city, truck.depotCell, truck.toCell, state);
        if (nextOrder) {
          truck.cargo = nextOrder.cargo;
          truck.amount = 0;
          truck.plannedAmount = nextOrder.amount;
          truck.orderTitle = nextOrder.orderTitle;
          truck.fromCell = nextOrder.fromCell;
          truck.toCell = nextOrder.toCell;
          truck.fromLabel = nextOrder.fromLabel;
          truck.toLabel = nextOrder.toLabel;
          truck.payout = nextOrder.payout;
          truck.effectLabel = nextOrder.effectLabel;
          truck.phase = "to_pickup";
          truck.path = nextOrder.pathToPickup;
          truck.step = 0;
          remaining.push(truck);
        } else {
          const ret = findRoadPath(city, truck.toCell, truck.depotCell);
          if (ret) {
            truck.amount = 0;
            truck.phase = "returning";
            truck.path = ret;
            truck.step = 0;
          }
          remaining.push(truck);
        }
      } else {
        // Returned to depot; drop so dispatch can assign fresh work next tick.
      }
    } else {
      remaining.push(truck);
    }
  }
  state.trucks = remaining;

  // Dispatch idle drivers at every depot.
  for (const depot of state.depots) {
    dispatchDepotTrucks(city, state, depot);
  }
}

export function logisticsDriverUpkeep(city: CityState): number {
  const state = city.progress?.logistics;
  if (!state) return 0;
  let drivers = 0;
  for (const d of state.depots) {
    if (city.services[d.cell] === ServiceKind.Logistics) drivers += d.drivers;
  }
  return drivers * DRIVER_UPKEEP;
}

export function isSupplyBoosted(city: CityState, cell: number): boolean {
  const info = city.progress?.logistics?.supplied[cell];
  return !!info && info.untilTick >= city.tick;
}

export interface DepotStatus {
  drivers: number;
  maxDrivers: number;
  activeTrucks: number;
  connectedRoad: boolean;
  reachableProducers: number;
  deliveries: number;
  earned: number;
  upkeep: number;
  hint: string;
  trucks: LogisticsTruck[];
}

export function depotStatus(city: CityState, cell: number): DepotStatus {
  const state = logisticsOf(city);
  const depot = state.depots.find((d) => d.cell === cell) ?? { cell, drivers: 0, deliveries: 0, earned: 0 };
  const connectedRoad = roadNeighbors(city, cell).length > 0;
  const trucks = state.trucks.filter((t) => t.depotCell === cell);
  let reachableProducers = 0;
  if (connectedRoad) {
    const count = city.width * city.height;
    for (let i = 0; i < count; i += 1) {
      if (isProducerCell(city, i) && findRoadPath(city, cell, i)) {
        reachableProducers += 1;
      }
    }
  }
  let hint = "Alle Fahrer im Einsatz — LKWs beliefern deine Betriebe.";
  if (!connectedRoad) hint = "Straße verbinden: Lege eine Straße direkt neben die Spedition.";
  else if (depot.drivers === 0) hint = "Stelle Fahrer ein, damit LKWs Rohstoffe abholen und ausliefern.";
  else if (reachableProducers === 0) hint = "Kein Betrieb am Straßennetz: Verbinde Holzfäller, Bauernhof, Bergwerk oder Fabrik.";
  else if (trucks.length === 0) hint = "Fahrer warten auf den nächsten Auftrag.";

  return {
    drivers: depot.drivers,
    maxDrivers: MAX_DRIVERS_PER_DEPOT,
    activeTrucks: trucks.length,
    connectedRoad,
    reachableProducers,
    deliveries: depot.deliveries,
    earned: depot.earned,
    upkeep: 16 + depot.drivers * DRIVER_UPKEEP,
    hint,
    trucks,
  };
}

export interface SupplyChainSummary {
  produces: string | null;
  receives: string | null;
  activeBoost: boolean;
  deliveries: number;
  enRoute: LogisticsTruck | null;
  hasDepot: boolean;
  line: string;
}

export function supplyStatusForBuilding(city: CityState, cell: number): SupplyChainSummary | null {
  const z = city.zones[cell];
  const svc = city.services[cell];
  const lvl = city.levels[cell];
  let produces: string | null = null;
  let receives: string | null = null;
  if (z === Zone.Lumber && lvl > 0) produces = "Holz → Fabrik / Hafen";
  else if (z === Zone.Mine && lvl > 0) produces = "Stahl → Fabrik / Park / Hafen";
  else if (z === Zone.Farm && lvl > 0) produces = "Lebensmittel → Gewerbe / Hafen";
  else if (z === Zone.Industrial && lvl > 0) {
    produces = "Waren → Gewerbe / Hafen";
    receives = "Holz & Stahl";
  } else if (z === Zone.Commercial && lvl > 0) {
    receives = "Lebensmittel & Waren";
  } else if (svc === ServiceKind.Harbor || svc === ServiceKind.Airport) {
    receives = "Holz, Stahl, Ernte & Waren (Export)";
  } else {
    return null;
  }

  const state = logisticsOf(city);
  const hasDepot = state.depots.some((d) => city.services[d.cell] === ServiceKind.Logistics);
  const info = state.supplied[cell];
  const activeBoost = !!info && info.untilTick >= city.tick;
  const enRoute = state.trucks.find((t) => t.fromCell === cell || t.toCell === cell) ?? null;

  let statusText: string;
  if (activeBoost) statusText = `Versorgt (+18 % Bonus · ${info.deliveries} Lieferungen)`;
  else if (enRoute) statusText = `LKW ${enRoute.plate} unterwegs (${enRoute.orderTitle})`;
  else if (hasDepot) statusText = info ? `Zuletzt beliefert (${info.deliveries}×)` : "Wartet auf Speditions-LKW";
  else statusText = "Spedition bauen für LKW-Lieferbonus";

  const roleText = produces && receives ? `${produces} · Empfängt: ${receives}` : produces ? `Liefert: ${produces}` : `Empfängt: ${receives}`;
  return {
    produces,
    receives,
    activeBoost,
    deliveries: info?.deliveries ?? 0,
    enRoute,
    hasDepot,
    line: `${roleText} · ${statusText}`,
  };
}
