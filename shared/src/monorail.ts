/**
 * Monorail (Einschienenbahn): lines on a beam above the city, laid with points like a ski run.
 * A line is only its points; curve, timetable and money are worked out from them. Trains are a function of the
 * clock (`trainPose`), so they need no state and everybody in a city sees the same train.
 */
import { cellCoords, cellIndex, cellToWorld, inBounds, worldToCell } from "./grid.ts";
import { pathPoint, smoothPath, type PathPoint, type SmoothPath } from "./smoothPath.ts";
import { ServiceKind, Zone, type ApplyResult, type CityState } from "./types.ts";

export interface TrainLine {
  /** 1–99, stays the same while the line exists. */
  id: number;
  name: string;
  /** x, z, stop (0/1) for every point. */
  points: number[];
  loop: boolean;
  model: number;
  color: number;
}

export interface TrainModel {
  name: string;
  /** Metres per second between the stops. */
  speed: number;
  cars: number;
  /** Euros per passenger and how many more people take this train. */
  fare: number;
  draw: number;
  price: number;
  upkeep: number;
}

export const TRAIN_MODELS: readonly TrainModel[] = [
  { name: "Stadtbahn", speed: 13, cars: 3, fare: 2, draw: 1, price: 6000, upkeep: 20 },
  { name: "Panorama", speed: 10, cars: 2, fare: 3, draw: 0.9, price: 9000, upkeep: 24 },
  { name: "Express", speed: 20, cars: 4, fare: 2, draw: 1.35, price: 16000, upkeep: 38 },
  { name: "Nostalgie", speed: 8, cars: 3, fare: 4, draw: 0.6, price: 7500, upkeep: 18 },
];
export const TRAIN_COLORS = [0xd9482c, 0x2f9c9c, 0xf5b83a, 0x5b4c58, 0x4f8a5b, 0x3f6fb0] as const;

export const TRAIN_MAX_LINES = 8;
export const TRAIN_MAX_POINTS = 40;
export const TRACK_COST = 14;
export const TRACK_COST_WATER = 24;
export const TRAIN_STOP_COST = 3500;
/** Running costs per ledger pass (every 4th tick). */
export const TRAIN_UPKEEP_METRE = 0.05;
export const TRAIN_UPKEEP_STOP = 20;
/** Residents within this many cells of a stop ride the train. */
export const TRAIN_REACH = 4;
/** Happiness and traffic relief around a stop. */
export const RAIL_STATION_RELIEF = 3;
export const RIDERS_PER_RESIDENT = 0.12;
export const RIDERS_PER_STATION_MAX = 120;
export const RAIL_HAPPY_BONUS = 0.06;
export const RAIL_TRAFFIC_RELIEF = 0.8;
/** Seconds at a stop and how hard a train pulls and brakes (m/s²). */
export const TRAIN_DWELL = 6;
export const TRAIN_ACCEL = 2;

/** From one car to the next in metres. */
export const CAR_ROOM = 5.5;

const NEAR_POINTS = 8;
const NEAR_STOPS = 40;
/** Tightest bend. */
const TIGHT = 11;
/** Crossing a street is fine, following it is not. */
const ALONG_ROAD = 34;
/** Two lines run at the same height. */
const APART = 7;

const round = (v: number): number => Math.round(v * 10) / 10;

export function cleanTrainLine(raw: unknown): TrainLine | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Record<keyof TrainLine, unknown>>;
  const list = r.points;
  if (!Number.isInteger(r.id) || (r.id as number) < 1 || (r.id as number) > 99 || typeof r.name !== "string") return null;
  if (!Array.isArray(list) || list.length % 3 !== 0 || list.length < 6 || list.length > TRAIN_MAX_POINTS * 3) return null;
  const points: number[] = [];
  for (let i = 0; i < list.length; i += 3) {
    const [x, z, stop] = [list[i], list[i + 1], list[i + 2]] as unknown[];
    if (typeof x !== "number" || typeof z !== "number" || !Number.isFinite(x + z) || Math.abs(x) > 2000 || Math.abs(z) > 2000) return null;
    points.push(round(x), round(z), stop ? 1 : 0);
  }
  const pick = (value: unknown, count: number): number => (Number.isInteger(value) && (value as number) >= 0 && (value as number) < count ? value as number : 0);
  return {
    id: r.id as number,
    name: r.name.replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 28) || `Linie ${r.id as number}`,
    points,
    loop: r.loop === true && points.length >= 9,
    model: pick(r.model, TRAIN_MODELS.length),
    color: pick(r.color, TRAIN_COLORS.length),
  };
}

export function cleanTrainLines(raw: unknown): TrainLine[] {
  const seen = new Set<number>();
  return (Array.isArray(raw) ? raw : []).map(cleanTrainLine).filter((line): line is TrainLine => line !== null && !seen.has(line.id) && !!seen.add(line.id)).slice(0, TRAIN_MAX_LINES);
}

export const trainLines = (city: CityState): readonly TrainLine[] => city.progress?.trains ?? [];

/* ---------------------------------------------------------------- track */

export interface TrainTrack {
  line: TrainLine;
  path: SmoothPath;
  /** Metres along the path, ascending. */
  stops: number[];
  trains: number;
  legs: Leg[];
  /** Seconds until everything repeats. */
  period: number;
}

interface Leg {
  from: number;
  to: number;
  /** Index into `stops` where the leg begins. */
  stop: number;
  start: number;
  drive: number;
}

const tracks = new Map<string, TrainTrack>();

/** Worked out once per shape: every message from the server brings new objects with the same points. */
export function trainTrack(line: TrainLine): TrainTrack {
  const key = `${line.model}${line.loop ? "o" : "-"}${line.points.join()}`;
  const known = tracks.get(key);
  if (known && known.line.name === line.name && known.line.color === line.color && known.line.id === line.id) return known;
  const track = known ? { ...known, line } : layTrack(line);
  if (tracks.size > 48) tracks.delete(tracks.keys().next().value!);
  tracks.set(key, track);
  return track;
}

function layTrack(line: TrainLine): TrainTrack {
  const flat: number[] = [];
  for (let i = 0; i < line.points.length; i += 3) flat.push(line.points[i]!, line.points[i + 1]!);
  let path = smoothPath(flat, line.loop);
  let marks = path.marks;
  if (!line.loop) {
    // Room for the train that stands at the last stop: the beam goes straight on for half its length
    const more = (TRAIN_MODELS[line.model]!.cars / 2) * CAR_ROOM + 1.5;
    const end = path.x.length - 1;
    const [from, to] = [path.yaw[0]!, path.yaw[end]!];
    path = smoothPath([path.x[0]! - Math.sin(from) * more, path.z[0]! - Math.cos(from) * more, ...flat, path.x[end]! + Math.sin(to) * more, path.z[end]! + Math.cos(to) * more], false);
    marks = path.marks.slice(1, -1);
  }
  const stops = marks.filter((_, i) => line.points[i * 3 + 2] === 1);
  const legs: Leg[] = [];
  let period = 0;
  if (stops.length > 1) {
    const n = stops.length;
    const order = line.loop ? [...stops.map((_, i) => i), n] : [...stops.map((_, i) => i), ...stops.map((_, i) => n - 1 - i).slice(1)];
    const place = (i: number): number => (i === n && line.loop ? stops[0]! + path.length : stops[i]!);
    for (let i = 0; i + 1 < order.length; i += 1) {
      const [from, to] = [place(order[i]!), place(order[i + 1]!)];
      const drive = driveTime(Math.abs(to - from), TRAIN_MODELS[line.model]!.speed);
      legs.push({ from, to, stop: order[i]! % n, start: period, drive });
      period += TRAIN_DWELL + drive;
    }
  }
  const trains = legs.length === 0 ? 0 : Math.max(1, Math.min(3, Math.round(period / 75)));
  return { line, path, stops, trains, legs, period };
}

/** Pull, roll, brake. */
function driveTime(way: number, speed: number): number {
  const ramp = (speed * speed) / TRAIN_ACCEL;
  return way <= ramp ? 2 * Math.sqrt(way / TRAIN_ACCEL) : way / speed + speed / TRAIN_ACCEL;
}

function driven(way: number, speed: number, t: number, total: number): number {
  const top = Math.min(speed, Math.sqrt(way * TRAIN_ACCEL));
  const ramp = top / TRAIN_ACCEL;
  if (t < ramp) return (TRAIN_ACCEL * t * t) / 2;
  if (t > total - ramp) return way - (TRAIN_ACCEL * (total - t) ** 2) / 2;
  return (top * ramp) / 2 + top * (t - ramp);
}

export interface TrainPose {
  /** Metres along the line (more than its length on the last stretch of a loop). */
  s: number;
  dir: 1 | -1;
  /** Index into `stops` while standing there, else −1. */
  stopped: number;
  /** Seconds since the halt. */
  halt: number;
}

/** Where train `n` of the line is at wall-clock `seconds`. */
export function trainPose(track: TrainTrack, seconds: number, n: number): TrainPose {
  const { legs, period } = track;
  if (legs.length === 0) return { s: track.stops[0] ?? 0, dir: 1, stopped: -1, halt: 0 };
  const t = (((seconds + (period * n) / track.trains) % period) + period) % period;
  let leg = legs[legs.length - 1]!;
  for (const next of legs) {
    if (t >= next.start + TRAIN_DWELL + next.drive) continue;
    leg = next;
    break;
  }
  const dir = leg.to > leg.from ? 1 : -1;
  const since = t - leg.start;
  if (since < TRAIN_DWELL) return { s: leg.from, dir, stopped: leg.stop, halt: since };
  return { s: leg.from + dir * driven(Math.abs(leg.to - leg.from), TRAIN_MODELS[track.line.model]!.speed, since - TRAIN_DWELL, leg.drive), dir, stopped: -1, halt: 0 };
}

/** The visit nearest in time: a train stands there now, or how long ago the last one left. */
export function stopVisit(track: TrainTrack, stop: number, seconds: number): { halt: number; since: number } {
  let since = Infinity;
  for (let n = 0; n < track.trains; n += 1) {
    for (const leg of track.legs) {
      if (leg.stop !== stop) continue;
      const t = (((seconds + (track.period * n) / track.trains - leg.start) % track.period) + track.period) % track.period;
      if (t < TRAIN_DWELL) return { halt: t, since: -1 };
      since = Math.min(since, t - TRAIN_DWELL);
    }
  }
  return { halt: -1, since };
}

export const trackPoint = (track: TrainTrack, s: number): PathPoint => pathPoint(track.path, s);

/* ---------------------------------------------------------------- rules */

const cellAt = (city: CityState, x: number, z: number): number => {
  const c = worldToCell(city, x, z);
  return c && inBounds(city, c.x, c.y) ? cellIndex(city, c.x, c.y) : -1;
};
const onRoad = (city: CityState, cell: number): boolean => (city.roads[cell]! & 16) !== 0;

/** Too tall, or nothing one would want a train to run through. */
export function railBlockedService(kind: number): boolean {
  return kind === ServiceKind.Tierpark || kind === ServiceKind.TierparkPart || kind === ServiceKind.Skatepark || kind === ServiceKind.SkateparkPart || kind === ServiceKind.Seaworld || kind === ServiceKind.SeaworldPart || kind === ServiceKind.Wheel || kind === ServiceKind.Tower || kind === ServiceKind.CityHall || kind === ServiceKind.Airport || kind === ServiceKind.AirportPart;
}

export interface TrainProblem { text: string; x: number; z: number }

/** Why the line cannot be built like this, and where. */
export function trainProblem(city: CityState, line: TrainLine): TrainProblem | null {
  const at = (i: number): { x: number; z: number } => ({ x: line.points[i * 3]!, z: line.points[i * 3 + 1]! });
  const count = line.points.length / 3;
  for (let i = 0; i < count; i += 1) {
    const p = at(i);
    if (cellAt(city, p.x, p.z) < 0) return { text: "Hier hört die Insel auf.", ...p };
    const next = i + 1 < count ? at(i + 1) : line.loop ? at(0) : null;
    if (next && Math.hypot(next.x - p.x, next.z - p.z) < NEAR_POINTS) return { text: "Zwei Punkte liegen zu dicht beieinander.", ...p };
  }
  const track = trainTrack(line);
  const { path } = track;
  const n = path.x.length;
  let road = 0;
  for (let i = 0; i < n; i += 1) {
    const p = { x: path.x[i]!, z: path.z[i]! };
    const cell = cellAt(city, p.x, p.z);
    if (cell < 0) return { text: "Hier hört die Insel auf.", ...p };
    if (railBlockedService(city.services[cell]!)) return { text: "Hier kommt die Bahn nicht durch.", ...p };
    if (i > 0) {
      const turn = path.yaw[i]! - path.yaw[i - 1]!;
      if (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > path.step / TIGHT) return { text: "Die Kurve ist zu eng.", ...p };
    }
    road = onRoad(city, cell) ? road + path.step : 0;
    if (road > ALONG_ROAD) return { text: "Über Straßen hinweg ja, aber nicht an ihnen entlang.", ...p };
  }
  for (const s of track.stops) {
    const p = pathPoint(path, s);
    const why = stopProblem(city, p.x, p.z);
    if (why) return { text: why, x: p.x, z: p.z };
    const turn = pathPoint(path, s + 6).yaw - pathPoint(path, s - 6).yaw;
    if (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > 0.34) return { text: "Die Haltestelle braucht ein gerades Stück.", x: p.x, z: p.z };
  }
  for (let i = 0; i < track.stops.length; i += 1) {
    const gap = i + 1 < track.stops.length ? track.stops[i + 1]! - track.stops[i]! : line.loop && i > 0 ? track.stops[0]! + path.length - track.stops[i]! : Infinity;
    if (gap < NEAR_STOPS) return { text: "Die Haltestellen liegen zu dicht beieinander.", ...pathPoint(path, track.stops[i]!) };
  }
  // The own line and all others in a grid, so that a long city stays quick
  const taken = new Map<string, number[]>();
  const box = (x: number, z: number): [number, number] => [Math.floor(x / APART), Math.floor(z / APART)];
  const hit = (x: number, z: number, s: number): boolean => {
    const [bx, bz] = box(x, z);
    for (let dx = -1; dx <= 1; dx += 1) for (let dz = -1; dz <= 1; dz += 1) {
      const list = taken.get(`${bx + dx},${bz + dz}`);
      if (!list) continue;
      for (let k = 0; k < list.length; k += 3) {
        if ((list[k]! - x) ** 2 + (list[k + 1]! - z) ** 2 >= APART * APART) continue;
        const way = s < 0 || list[k + 2]! < 0 ? Infinity : Math.abs(list[k + 2]! - s);
        if (Math.min(way, line.loop ? path.length - way : Infinity) > APART * 3 || way === Infinity) return true;
      }
    }
    return false;
  };
  const take = (x: number, z: number, s: number): void => {
    const key = box(x, z).join();
    const list = taken.get(key);
    if (list) list.push(x, z, s);
    else taken.set(key, [x, z, s]);
  };
  for (const other of trainLines(city)) {
    if (other.id === line.id) continue;
    const { path: way } = trainTrack(other);
    for (let i = 0; i < way.x.length; i += 1) take(way.x[i]!, way.z[i]!, -1);
  }
  for (let i = 0; i < n; i += 1) {
    const p = { x: path.x[i]!, z: path.z[i]! };
    if (hit(p.x, p.z, i * path.step)) return { text: "Hier fährt schon eine Bahn.", ...p };
    take(p.x, p.z, i * path.step);
  }
  return null;
}

export function stopProblem(city: CityState, x: number, z: number): string | null {
  const cell = cellAt(city, x, z);
  if (cell < 0) return "Hier hört die Insel auf.";
  if (onRoad(city, cell)) return "Die Haltestelle gehört neben die Straße.";
  if (city.terrain[cell] === 1) return "Über Wasser kann niemand einsteigen.";
  const service = city.services[cell]!;
  if (city.zones[cell] !== Zone.None || city.levels[cell]! > 0 || (service !== ServiceKind.None && service !== ServiceKind.Lamp)) return "Für die Haltestelle steht hier etwas im Weg.";
  return null;
}

/* ---------------------------------------------------------------- money and use */

export interface RailNetwork {
  tracks: TrainTrack[];
  /** Cells with a stop. */
  stops: Set<number>;
  /** 1 = a stop with trains is close by. */
  relief: Uint8Array;
}

let known: { trains: unknown; size: number; net: RailNetwork } | null = null;

export function railNetwork(city: CityState): RailNetwork {
  const trains = city.progress?.trains;
  const size = city.roads.length;
  if (known && known.trains === trains && known.size === size) return known.net;
  const net: RailNetwork = { tracks: (trains ?? []).map(trainTrack), stops: new Set(), relief: new Uint8Array(size) };
  for (const track of net.tracks) {
    for (const s of track.stops) {
      const p = pathPoint(track.path, s);
      const cell = cellAt(city, p.x, p.z);
      if (cell < 0) continue;
      net.stops.add(cell);
      if (track.trains === 0) continue;
      const { x, y } = cellCoords(city, cell);
      for (let dy = -RAIL_STATION_RELIEF; dy <= RAIL_STATION_RELIEF; dy += 1) for (let dx = -RAIL_STATION_RELIEF; dx <= RAIL_STATION_RELIEF; dx += 1) if (inBounds(city, x + dx, y + dy)) net.relief[cellIndex(city, x + dx, y + dy)] = 1;
    }
  }
  known = { trains, size, net };
  return net;
}

/** A stop of the monorail stands on this cell. */
export const isRail = (city: CityState, index: number): boolean => !!city.progress?.trains?.length && railNetwork(city).stops.has(index);

/** A stop with trains is close by (happiness and traffic relief). */
export const railRelief = (city: CityState, index: number): boolean => !!city.progress?.trains?.length && railNetwork(city).relief[index] === 1;

/** People around a place who take the train. */
export function stationRiders(city: CityState, at: number, reach = 1): number {
  const { x, y } = cellCoords(city, at);
  let people = 0;
  for (let dy = -TRAIN_REACH; dy <= TRAIN_REACH; dy += 1) for (let dx = -TRAIN_REACH; dx <= TRAIN_REACH; dx += 1) {
    if (!inBounds(city, x + dx, y + dy)) continue;
    const cell = cellIndex(city, x + dx, y + dy);
    if (city.zones[cell] === Zone.Residential && city.levels[cell]! > 0) people += city.levels[cell]! * 12;
  }
  return Math.min(RIDERS_PER_STATION_MAX, Math.round(people * RIDERS_PER_RESIDENT * reach));
}

export interface LineBooks { riders: number; income: number; upkeep: number }

export function lineBooks(city: CityState, track: TrainTrack): LineBooks {
  const model = TRAIN_MODELS[track.line.model]!;
  const upkeep = Math.round(track.path.length * TRAIN_UPKEEP_METRE + track.stops.length * TRAIN_UPKEEP_STOP + track.trains * model.upkeep);
  if (track.trains === 0) return { riders: 0, income: 0, upkeep };
  // More stops are more places to go
  const reach = Math.min(1.5, 0.8 + track.stops.length * 0.1) * model.draw;
  let riders = 0;
  for (const s of track.stops) {
    const p = pathPoint(track.path, s);
    const cell = cellAt(city, p.x, p.z);
    if (cell >= 0) riders += stationRiders(city, cell, reach);
  }
  return { riders, income: riders * model.fare, upkeep };
}

/** Tickets and running costs of all lines per ledger pass. */
export function railBooks(city: CityState): LineBooks {
  const sum = { riders: 0, income: 0, upkeep: 0 };
  if (!city.progress?.trains?.length) return sum;
  for (const track of railNetwork(city).tracks) {
    const one = lineBooks(city, track);
    sum.riders += one.riders;
    sum.income += one.income;
    sum.upkeep += one.upkeep;
  }
  return sum;
}

/** What track, stops and trains cost together. */
export function trainCost(city: CityState, line: TrainLine): number {
  const { path, stops, trains } = trainTrack(line);
  let sum = 0;
  for (let i = 0; i < path.x.length; i += 1) {
    const cell = cellAt(city, path.x[i]!, path.z[i]!);
    sum += path.step * (cell >= 0 && city.terrain[cell] === 1 ? TRACK_COST_WATER : TRACK_COST);
  }
  return Math.round((sum + stops.length * TRAIN_STOP_COST + trains * TRAIN_MODELS[line.model]!.price) / 10) * 10;
}

/** To pay for a change; what is given back brings a third. */
export function trainChange(city: CityState, before: TrainLine | undefined, after: TrainLine | null): number {
  const diff = (after ? trainCost(city, after) : 0) - (before ? trainCost(city, before) : 0);
  return diff >= 0 ? diff : Math.ceil(diff / 3);
}

/** Builds a line, changes it, or takes it away (`line` = null). */
export function applyTrain(city: CityState, id: number, line: TrainLine | null, lines: TrainLine[]): ApplyResult & { lines?: TrainLine[] } {
  const no = (reason: string): ApplyResult => ({ ok: false, reason, spent: 0, applied: [], rejected: [] });
  const before = lines.find((entry) => entry.id === id);
  if (line ? line.id !== id || (!before && lines.length >= TRAIN_MAX_LINES) || trainProblem(city, line) !== null : !before) return no("rejected");
  const cost = trainChange(city, before, line);
  if (cost > 0 && city.funds < cost) return no("funds");
  city.funds -= cost;
  city.revision += 1;
  const next = before ? lines.flatMap((entry) => (entry.id !== id ? [entry] : line ? [line] : [])) : [...lines, line!];
  const cells = new Set<number>();
  for (const one of [before, line]) {
    if (!one) continue;
    const { path, stops } = trainTrack(one);
    for (const s of stops) {
      const p = pathPoint(path, s);
      cells.add(cellAt(city, p.x, p.z));
    }
  }
  return { ok: true, spent: Math.max(0, cost), applied: [...cells].filter((cell) => cell >= 0), rejected: [], lines: next };
}

/** Free number for a new line. */
export const freeTrainId = (lines: readonly TrainLine[]): number => {
  let id = 1;
  while (lines.some((line) => line.id === id)) id += 1;
  return id;
};

/** World middle of a cell, for laying lines by rule. */
export const cellMiddle = (city: CityState, cell: number): { x: number; z: number } => {
  const { x, y } = cellCoords(city, cell);
  return cellToWorld(city, x, y);
};
