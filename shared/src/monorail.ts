/**
 * Monorail (Einschienenbahn): an elevated track layer on top of roads, water and buildings.
 * Cells hold the track (`city.rail`): low nibble = explicit links N/E/S/W (a cell links to at most two
 * neighbours, so every network is a path or a loop), bit 4 = track present, bit 5 = station.
 * Trains are pure client animation: `trainPose` is a function of wall-clock time, so it needs no sim
 * state and every co-op player sees the same train.
 */
import { DIRS, cellCoords, cellIndex, cellToWorld, inBounds } from "./grid.ts";
import { ServiceKind, Zone, type ApplyResult, type CityState } from "./types.ts";

export const RAIL_TRACK = 0b10000;
export const RAIL_STATION = 0b100000;

export const RAIL_COST = 120;
export const RAIL_COST_WATER = 210;
export const RAIL_STATION_COST = 3500;
/** Running costs per ledger pass (every 4th tick, same rhythm as all other upkeep). */
export const RAIL_UPKEEP_TRACK = 0.5;
export const RAIL_UPKEEP_STATION = 20;
export const RAIL_UPKEEP_TRAIN = 20;
/** Residents within this many cells (Chebyshev) of a working station ride the train. */
export const RAIL_STATION_REACH = 4;
/** Happiness / traffic relief radius around a working station. */
export const RAIL_STATION_RELIEF = 3;
export const RAIL_TICKET_PRICE = 2;
export const RIDERS_PER_RESIDENT = 0.12;
export const RIDERS_PER_STATION_MAX = 120;
export const RAIL_HAPPY_BONUS = 0.06;
export const RAIL_TRAFFIC_RELIEF = 0.8;

/** Cruise pace (cells per second) – a leisurely ride – and how long the train waits at a stop (s). */
export const RAIL_TRAIN_SPEED = 1.1;
export const RAIL_TRAIN_DWELL = 5;
const LEG_EASE = 1.6;

const OPPOSITE: Record<number, number> = { 1: 4, 2: 8, 4: 1, 8: 2 };

export function isRail(city: CityState, index: number): boolean {
  return index >= 0 && index < city.rail.length && (city.rail[index] & RAIL_TRACK) !== 0;
}

export function isRailStation(city: CityState, index: number): boolean {
  return index >= 0 && index < city.rail.length && (city.rail[index] & RAIL_STATION) !== 0;
}

function degree(mask: number): number {
  return ((mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1) + ((mask >> 3) & 1));
}

/** Services whose tall silhouettes would poke through the track. */
export function railBlockedService(kind: number): boolean {
  return kind === ServiceKind.Tierpark || kind === ServiceKind.TierparkPart || kind === ServiceKind.Skatepark || kind === ServiceKind.SkateparkPart || kind === ServiceKind.Seaworld || kind === ServiceKind.SeaworldPart || kind === ServiceKind.Wheel || kind === ServiceKind.Tower || kind === ServiceKind.CityHall || kind === ServiceKind.Airport || kind === ServiceKind.AirportPart;
}

export function railCellCost(city: CityState, index: number): number {
  return city.terrain[index] === 1 ? RAIL_COST_WATER : RAIL_COST;
}

export function canPlaceRail(city: CityState, index: number): boolean {
  if (index < 0 || index >= city.rail.length) return false;
  if (isRail(city, index)) return false;
  return !railBlockedService(city.services[index]);
}

export function railBlockReason(city: CityState, index: number): string | null {
  if (index < 0 || index >= city.rail.length) return "Außerhalb der Karte.";
  if (isRail(city, index)) return "Hier fährt schon die Bahn.";
  if (railBlockedService(city.services[index])) return "Unter diesem Gebäude kann keine Bahn fahren.";
  return null;
}

export function canPlaceStation(city: CityState, index: number): boolean {
  return stationBlockReason(city, index) === null;
}

export function stationBlockReason(city: CityState, index: number): string | null {
  if (index < 0 || index >= city.rail.length) return "Außerhalb der Karte.";
  if (!isRail(city, index)) return "Haltestellen stehen auf dem Gleis: erst Gleis bauen.";
  if (isRailStation(city, index)) return "Hier ist schon eine Haltestelle.";
  if (city.terrain[index] === 1) return "Über Wasser kann niemand einsteigen: Haltestelle auf festem Boden.";
  const links = city.rail[index]! & 15;
  if (links === 3 || links === 6 || links === 9 || links === 12) return "Haltestellen brauchen ein gerades Gleisstück, keine Kurve.";
  return null;
}

function neighbourBit(city: CityState, from: number, to: number): number {
  const a = cellCoords(city, from);
  const b = cellCoords(city, to);
  for (const dir of DIRS) if (a.x + dir.dx === b.x && a.y + dir.dy === b.y) return dir.bit;
  return 0;
}

/** Lay track along an ordered, cell-by-cell connected stroke. Stops at the first cell that cannot be built. */
export function applyRail(city: CityState, cells: readonly number[]): ApplyResult {
  const touched = new Set<number>();
  const rejected: number[] = [];
  let spent = 0;
  let reason: string | undefined;
  let prev = -1;
  const path: number[] = [];
  for (const cell of cells) if (path[path.length - 1] !== cell) path.push(cell);
  const stop = (step: number, why: string): void => {
    rejected.push(...path.slice(step));
    reason = why;
  };
  for (let step = 0; step < path.length; step += 1) {
    const index = path[step]!;
    if (!Number.isInteger(index) || index < 0 || index >= city.rail.length) {
      stop(step, "rejected");
      break;
    }
    let bit = 0;
    if (prev >= 0) {
      bit = neighbourBit(city, prev, index);
      if (bit === 0) {
        stop(step, "rejected");
        break;
      }
    }
    const fresh = !isRail(city, index);
    if (fresh) {
      if (!canPlaceRail(city, index)) {
        stop(step, "rejected");
        break;
      }
      const cost = railCellCost(city, index);
      if (city.funds < spent + cost) {
        stop(step, "funds");
        break;
      }
      spent += cost;
      city.rail[index] = RAIL_TRACK;
    }
    if (prev >= 0 && (city.rail[prev]! & bit) === 0) {
      if (degree(city.rail[prev]! & 15) >= 2 || degree(city.rail[index]! & 15) >= 2) {
        // A third branch: a line stays one path or loop. Undo a cell that was only placed for this link.
        if (fresh) {
          spent -= railCellCost(city, index);
          city.rail[index] = 0;
        }
        stop(step, "rejected");
        break;
      }
      city.rail[prev]! |= bit;
      city.rail[index]! |= OPPOSITE[bit]!;
      touched.add(prev);
      touched.add(index);
    }
    if (fresh) touched.add(index);
    prev = index;
  }
  const applied = [...touched];
  if (applied.length === 0) return { ok: false, reason: reason ?? "rejected", spent: 0, applied, rejected };
  city.funds -= spent;
  city.revision += 1;
  return { ok: true, reason: rejected.length > 0 ? reason : undefined, spent, applied, rejected };
}

export function applyStation(city: CityState, index: number): ApplyResult {
  if (!canPlaceStation(city, index)) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [index] };
  if (city.funds < RAIL_STATION_COST) return { ok: false, reason: "funds", spent: 0, applied: [], rejected: [index] };
  city.rail[index] |= RAIL_STATION;
  city.funds -= RAIL_STATION_COST;
  city.revision += 1;
  return { ok: true, spent: RAIL_STATION_COST, applied: [index], rejected: [] };
}

/** Remove track. A station goes first (the track stays); a second pass removes the track piece itself. */
export function stripRail(city: CityState, cells: readonly number[]): ApplyResult {
  const applied: number[] = [];
  const rejected: number[] = [];
  const seen = new Set<number>();
  for (const index of cells) {
    if (seen.has(index)) continue;
    seen.add(index);
    if (!isRail(city, index)) {
      rejected.push(index);
      continue;
    }
    if (isRailStation(city, index)) {
      city.rail[index] &= ~RAIL_STATION;
      city.funds += Math.floor(RAIL_STATION_COST / 3);
      applied.push(index);
      continue;
    }
    const { x, y } = cellCoords(city, index);
    for (const dir of DIRS) {
      if ((city.rail[index]! & dir.bit) === 0) continue;
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (inBounds(city, nx, ny)) city.rail[cellIndex(city, nx, ny)]! &= ~OPPOSITE[dir.bit]!;
    }
    city.rail[index] = 0;
    city.funds += Math.floor(RAIL_COST / 3);
    applied.push(index);
  }
  if (applied.length === 0) return { ok: false, reason: "rejected", spent: 0, applied, rejected };
  city.revision += 1;
  return { ok: true, spent: 0, applied, rejected };
}

/* ---------------------------------------------------------------- network */

export interface RailLine {
  /** Track cells in driving order. */
  cells: number[];
  loop: boolean;
  /** Indices into `cells` that carry a station (ascending). */
  stops: number[];
  /** Trains on this line (0 when the line has fewer than two stations). */
  trains: number;
}

export interface RailNetwork {
  lines: RailLine[];
  /** Total track cells / stations / trains / running stations (on a line with ≥ 2 stops). */
  cells: number;
  stations: number;
  workingStations: number;
  trains: number;
  /** 1 = a working station is within RAIL_STATION_RELIEF cells. */
  relief: Uint8Array;
  /** Working station cells. */
  working: number[];
}

let cacheKey: Uint8Array | null = null;
let cacheRev = -1;
let cacheValue: RailNetwork | null = null;

function emptyNetwork(city: CityState): RailNetwork {
  return { lines: [], cells: 0, stations: 0, workingStations: 0, trains: 0, relief: new Uint8Array(city.rail.length), working: [] };
}

/** Number of trains: one per line, a second one on long lines so stops come around faster. */
export function trainsFor(stops: number, cells: number): number {
  if (stops < 2) return 0;
  return stops >= 4 || cells >= 28 ? 2 : 1;
}

export function railNetwork(city: CityState): RailNetwork {
  if (cacheKey === city.rail && cacheRev === city.revision && cacheValue) return cacheValue;
  const net = buildNetwork(city);
  cacheKey = city.rail;
  cacheRev = city.revision;
  cacheValue = net;
  return net;
}

function buildNetwork(city: CityState): RailNetwork {
  const rail = city.rail;
  let any = false;
  for (let index = 0; index < rail.length; index += 1) {
    if ((rail[index]! & RAIL_TRACK) !== 0) {
      any = true;
      break;
    }
  }
  const net = emptyNetwork(city);
  if (!any) return net;
  const seen = new Uint8Array(rail.length);
  const step = (from: number, bit: number): number => {
    const { x, y } = cellCoords(city, from);
    const dir = DIRS.find((entry) => entry.bit === bit)!;
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    return inBounds(city, nx, ny) ? cellIndex(city, nx, ny) : -1;
  };
  const component = (start: number): number[] => {
    const out: number[] = [];
    const queue = [start];
    seen[start] = 1;
    for (let head = 0; head < queue.length; head += 1) {
      const current = queue[head]!;
      out.push(current);
      for (const dir of DIRS) {
        if ((rail[current]! & dir.bit) === 0) continue;
        const next = step(current, dir.bit);
        if (next < 0 || seen[next] || (rail[next]! & RAIL_TRACK) === 0) continue;
        seen[next] = 1;
        queue.push(next);
      }
    }
    return out;
  };
  for (let index = 0; index < rail.length; index += 1) {
    if ((rail[index]! & RAIL_TRACK) === 0 || seen[index]) continue;
    const members = component(index);
    net.cells += members.length;
    let valid = true;
    let head = -1;
    for (const cell of members) {
      const d = degree(rail[cell]! & 15);
      if (d > 2) valid = false;
      if (d <= 1 && head < 0) head = cell;
    }
    const loop = head < 0;
    if (!valid) continue;
    // Walk the path from one end (or around the loop).
    const order: number[] = [];
    let current = loop ? Math.min(...members) : head;
    let came = 0;
    for (let guard = 0; guard <= members.length; guard += 1) {
      order.push(current);
      let nextBit = 0;
      for (const dir of DIRS) {
        if ((rail[current]! & dir.bit) === 0 || dir.bit === came) continue;
        nextBit = dir.bit;
        break;
      }
      if (nextBit === 0) break;
      const next = step(current, nextBit);
      if (next < 0 || (loop && next === order[0])) break;
      if (order.length >= members.length) break;
      came = OPPOSITE[nextBit]!;
      current = next;
    }
    const stops: number[] = [];
    order.forEach((cell, k) => {
      if ((rail[cell]! & RAIL_STATION) !== 0) stops.push(k);
    });
    net.stations += stops.length;
    const trains = trainsFor(stops.length, order.length);
    net.lines.push({ cells: order, loop, stops, trains });
    if (trains > 0) {
      net.workingStations += stops.length;
      net.trains += trains;
      for (const k of stops) net.working.push(order[k]!);
    }
  }
  for (const station of net.working) {
    const { x, y } = cellCoords(city, station);
    for (let dy = -RAIL_STATION_RELIEF; dy <= RAIL_STATION_RELIEF; dy += 1) {
      for (let dx = -RAIL_STATION_RELIEF; dx <= RAIL_STATION_RELIEF; dx += 1) {
        if (inBounds(city, x + dx, y + dy)) net.relief[cellIndex(city, x + dx, y + dy)] = 1;
      }
    }
  }
  return net;
}

/** True when a working monorail station is close by (happiness and traffic relief). */
export function railRelief(city: CityState, index: number): boolean {
  return railNetwork(city).relief[index] === 1;
}

export interface RailBooks {
  lines: number;
  cells: number;
  stations: number;
  workingStations: number;
  trains: number;
  riders: number;
  income: number;
  upkeep: number;
}

/** Ticket income and running costs per ledger pass. */
export function railBooks(city: CityState): RailBooks {
  const net = railNetwork(city);
  const books: RailBooks = {
    lines: net.lines.filter((line) => line.trains > 0).length,
    cells: net.cells,
    stations: net.stations,
    workingStations: net.workingStations,
    trains: net.trains,
    riders: 0,
    income: 0,
    upkeep: 0,
  };
  if (net.cells === 0) return books;
  books.upkeep = Math.round(net.cells * RAIL_UPKEEP_TRACK + net.stations * RAIL_UPKEEP_STATION + net.trains * RAIL_UPKEEP_TRAIN);
  for (const line of net.lines) {
    if (line.trains <= 0) continue;
    // A longer network is worth more to ride: more places to go.
    const reach = Math.min(1.5, 0.8 + line.stops.length * 0.1);
    for (const k of line.stops) {
      books.riders += stationRiders(city, line.cells[k]!, reach);
    }
  }
  books.income = books.riders * RAIL_TICKET_PRICE;
  return books;
}

/** Residents around a station who take the train (ride share capped per station). */
export function stationRiders(city: CityState, station: number, reach = 1): number {
  const { x, y } = cellCoords(city, station);
  let people = 0;
  for (let dy = -RAIL_STATION_REACH; dy <= RAIL_STATION_REACH; dy += 1) {
    for (let dx = -RAIL_STATION_REACH; dx <= RAIL_STATION_REACH; dx += 1) {
      if (!inBounds(city, x + dx, y + dy)) continue;
      const cell = cellIndex(city, x + dx, y + dy);
      if (city.zones[cell] === Zone.Residential && city.levels[cell] > 0) people += city.levels[cell]! * 12;
    }
  }
  return Math.min(RIDERS_PER_STATION_MAX, Math.round(people * RIDERS_PER_RESIDENT * reach));
}

/** Line (and its working state) that owns a track cell, or null. */
export function railLineAt(city: CityState, index: number): { line: RailLine; number: number; k: number } | null {
  const net = railNetwork(city);
  for (let n = 0; n < net.lines.length; n += 1) {
    const k = net.lines[n]!.cells.indexOf(index);
    if (k >= 0) return { line: net.lines[n]!, number: n + 1, k };
  }
  return null;
}

/* ---------------------------------------------------------------- timetable */

interface Leg {
  from: number;
  to: number;
  /** Time at the stop before leaving (s) and driving time (s). */
  dwell: number;
  drive: number;
}

function timetable(line: RailLine): { legs: Leg[]; period: number } {
  const stops = line.stops;
  const n = line.cells.length;
  const way: number[] = [];
  if (line.loop) {
    for (const stop of stops) way.push(stop);
    way.push(stops[0]! + n);
  } else {
    for (const stop of stops) way.push(stop);
    for (let i = stops.length - 2; i >= 0; i -= 1) way.push(stops[i]!);
  }
  const legs: Leg[] = [];
  let period = 0;
  for (let i = 0; i + 1 < way.length; i += 1) {
    const dist = Math.abs(way[i + 1]! - way[i]!);
    const drive = dist / RAIL_TRAIN_SPEED + LEG_EASE;
    legs.push({ from: way[i]!, to: way[i + 1]!, dwell: RAIL_TRAIN_DWELL, drive });
    period += RAIL_TRAIN_DWELL + drive;
  }
  return { legs, period };
}

export interface TrainPose {
  /** Position along the line in cells (may exceed the cell count on loops: wrap it). */
  s: number;
  /** +1 forward / −1 back along `cells`. */
  dir: 1 | -1;
  /** Index into `line.stops` while standing at a station, otherwise −1. */
  stopped: number;
  /** 0–1 how much of the stop is over (doors). */
  phase: number;
}

const timetableCache = new WeakMap<RailLine, { legs: Leg[]; period: number }>();

/** Where train `train` of `line` is at wall-clock `seconds`. Deterministic, no state. */
export function trainPose(line: RailLine, seconds: number, train: number): TrainPose {
  let table = timetableCache.get(line);
  if (!table) {
    table = timetable(line);
    timetableCache.set(line, table);
  }
  const { legs, period } = table;
  if (legs.length === 0 || period <= 0) return { s: line.stops[0] ?? 0, dir: 1, stopped: 0, phase: 0 };
  const offset = (period * train) / Math.max(1, line.trains);
  let t = (((seconds + offset) % period) + period) % period;
  for (const leg of legs) {
    if (t < leg.dwell) {
      const stopCell = ((leg.from % line.cells.length) + line.cells.length) % line.cells.length;
      return { s: leg.from, dir: leg.to >= leg.from ? 1 : -1, stopped: line.stops.indexOf(stopCell), phase: t / leg.dwell };
    }
    t -= leg.dwell;
    if (t < leg.drive) {
      const u = t / leg.drive;
      const eased = u * u * (3 - 2 * u);
      return { s: leg.from + (leg.to - leg.from) * eased, dir: leg.to >= leg.from ? 1 : -1, stopped: -1, phase: 0 };
    }
    t -= leg.drive;
  }
  return { s: legs[0]!.from, dir: 1, stopped: -1, phase: 0 };
}

export interface RailPoint {
  x: number;
  z: number;
  /** Heading for Object3D.rotation.y when the model's nose points +z. */
  yaw: number;
  /** Interpolated height from the per-cell `heights` (0 without them). */
  y: number;
}

/** World position and heading at line position `s` (cells); the track is smoothed through corners. */
export function railPoint(city: CityState, line: RailLine, s: number, heights?: ArrayLike<number>): RailPoint {
  const n = line.cells.length;
  let pos = s;
  if (line.loop) pos = ((s % n) + n) % n;
  else pos = Math.max(-0.5, Math.min(n - 0.5, s));
  const base = Math.floor(pos + 0.5);
  const t = pos - base;
  const at = (k: number): { x: number; z: number } | null => {
    if (line.loop) k = ((k % n) + n) % n;
    else if (k < 0 || k >= n) return null;
    const c = cellCoords(city, line.cells[k]!);
    return cellToWorld(city, c.x, c.y);
  };
  const c = at(base) ?? at(Math.max(0, Math.min(n - 1, base)))!;
  const prev = at(base - 1);
  const next = at(base + 1);
  const wrap = (k: number): number => (line.loop ? ((k % n) + n) % n : Math.max(0, Math.min(n - 1, k)));
  const yc = heights ? heights[wrap(base)]! : 0;
  const ya = heights ? (prev ? (yc + heights[wrap(base - 1)]!) / 2 : yc) : 0;
  const yb = heights ? (next ? (yc + heights[wrap(base + 1)]!) / 2 : yc) : 0;
  let a = prev ? { x: (c.x + prev.x) / 2, z: (c.z + prev.z) / 2 } : null;
  let b = next ? { x: (c.x + next.x) / 2, z: (c.z + next.z) / 2 } : null;
  if (!a && !b) return { x: c.x, z: c.z, yaw: 0, y: yc };
  if (!a) a = { x: 2 * c.x - b!.x, z: 2 * c.z - b!.z };
  if (!b) b = { x: 2 * c.x - a.x, z: 2 * c.z - a.z };
  const q = t + 0.5;
  const w0 = (1 - q) * (1 - q);
  const w1 = 2 * (1 - q) * q;
  const w2 = q * q;
  const x = w0 * a.x + w1 * c.x + w2 * b.x;
  const z = w0 * a.z + w1 * c.z + w2 * b.z;
  const dx = 2 * (1 - q) * (c.x - a.x) + 2 * q * (b.x - c.x);
  const dz = 2 * (1 - q) * (c.z - a.z) + 2 * q * (b.z - c.z);
  return { x, z, yaw: Math.atan2(dx, dz), y: w0 * ya + w1 * yc + w2 * yb };
}

/**
 * Timetable in seconds (client animation only): when a train stops at which station.
 * `dwellAt(line, stop)` gives every dwell window's start time inside one period.
 */
export interface RailDwellWindow {
  /** Seconds from the start of the line period. */
  start: number;
  /** Index into `line.stops`. */
  stop: number;
}

const windowCache = new WeakMap<RailLine, { windows: RailDwellWindow[]; period: number }>();

export function railDwellWindows(line: RailLine): { windows: RailDwellWindow[]; period: number } {
  let cached = windowCache.get(line);
  if (cached) return cached;
  const table = timetable(line);
  const windows: RailDwellWindow[] = [];
  let start = 0;
  const n = line.cells.length;
  for (const leg of table.legs) {
    const cell = ((leg.from % n) + n) % n;
    windows.push({ start, stop: line.stops.indexOf(cell) });
    start += leg.dwell + leg.drive;
  }
  cached = { windows, period: table.period };
  windowCache.set(line, cached);
  return cached;
}

/** Line period in seconds. */
export function railPeriod(line: RailLine): number {
  return railDwellWindows(line).period;
}
