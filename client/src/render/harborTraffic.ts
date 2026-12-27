/**
 * Schiffsverkehr am Hafen: ein Fahrplan statt Zufall, damit sich nie zwei Schiffe einen Liegeplatz teilen.
 *
 * Eine Seite des Piers gehört dem Stammfrachter. An der anderen legen die Besucher nacheinander an: Bug voran
 * einlaufen, liegen, rückwärts ablegen, wenden, große Runde auf See. Kutter und Segler haben eigene Reviere.
 * Die Wege werden einmal beim Planen berechnet (Stützpunkte alle 0,25 s), pro Bild wird nur nachgeschlagen.
 */
import {
  boatHullOnWater,
  CELL_SIZE,
  cellCoords,
  cellToWorld,
  HARBOR_PIER_TIP_ALONG,
  berthSideOffset,
  BOAT_HULL,
  waterDir,
  type CityState,
} from "../../../shared/src/index.ts";
import type { BoatKind } from "./boatModels.ts";

/** Höhe der Wasserlinie für alle Boote. */
export const BOAT_SEA_Y = -0.34;
const STEP = 0.25;
/** So lange liegt ein Besucher am Pier, und so lange bleibt der Platz danach frei. */
const DOCK = 14;
const CLEAR = 36;

export interface BoatRoute {
  /** x, z, Drehung, Tempo (rückwärts negativ) je Stützpunkt. */
  track: Float32Array;
  period: number;
}

export interface HarborBoat {
  kind: BoatKind;
  route: BoatRoute;
  offset: number;
  wobble: number;
}

export interface BoatPose {
  x: number;
  z: number;
  rot: number;
  speed: number;
}

interface Local {
  a: number;
  s: number;
  heading: number;
  /** Zeit in Sekunden ab Start. */
  t: number;
  v: number;
}

const THRUST = 0.55;

/** Baut einen Weg aus Geraden und Bögen; `heading` 0 zeigt auf See, positiv dreht zur Seite +s. */
class Pilot {
  readonly path: Local[] = [];
  private a: number;
  private s: number;
  private heading: number;
  private t = 0;
  private v = 0;

  constructor(a: number, s: number, heading: number) {
    this.a = a;
    this.s = s;
    this.heading = heading;
    this.path.push({ a, s, heading, t: 0, v: 0 });
  }

  wait(seconds: number): this {
    this.t += seconds;
    this.v = 0;
    this.path.push({ a: this.a, s: this.s, heading: this.heading, t: this.t, v: 0 });
    return this;
  }

  /** `turn` in Bogenmaß über die Strecke verteilt; `speed` negativ = rückwärts; Tempo gleitet zum Zielwert. */
  sail(length: number, turn: number, speed: number): this {
    const n = Math.max(2, Math.ceil(length / 0.8));
    const [from, to] = [Math.abs(this.v), Math.abs(speed)];
    const gear = Math.sign(speed);
    const ds = length / n;
    for (let i = 1; i <= n; i += 1) {
      // Gleichmäßig beschleunigen; gebremst wird erst am Ende der Strecke
      const pace = Math.max(0.3, to > from ? Math.min(to, Math.sqrt(from * from + 2 * THRUST * i * ds)) : Math.min(from, Math.sqrt(to * to + 2 * THRUST * (length - i * ds))));
      this.heading += turn / n / 2;
      this.a += Math.cos(this.heading) * ds * gear;
      this.s += Math.sin(this.heading) * ds * gear;
      this.heading += turn / n / 2;
      this.t += ds / pace;
      this.path.push({ a: this.a, s: this.s, heading: this.heading, t: this.t, v: pace * gear });
    }
    this.v = speed;
    return this;
  }

  get time(): number {
    return this.t;
  }
}

interface Frame {
  ox: number;
  oz: number;
  dx: number;
  dz: number;
  rot: number;
}

function frameOf(city: CityState, cell: number): Frame {
  const { x, y } = cellCoords(city, cell);
  const origin = cellToWorld(city, x, y);
  const dir = waterDir(city, x, y);
  return { ox: origin.x, oz: origin.z, dx: dir.dx, dz: dir.dy, rot: Math.atan2(dir.dx, dir.dy) };
}

/** Rechnet den Weg in Weltkoordinaten um und verteilt ihn gleichmäßig auf die Zeit. */
function bake(frame: Frame, path: Local[], period: number): BoatRoute {
  const n = Math.round(period / STEP);
  const track = new Float32Array((n + 1) * 4);
  let k = 0;
  for (let i = 0; i <= n; i += 1) {
    const t = Math.min(i * STEP, path[path.length - 1]!.t);
    while (k < path.length - 2 && path[k + 1]!.t < t) k += 1;
    const [p, q] = [path[k]!, path[k + 1]!];
    const u = q.t > p.t ? (t - p.t) / (q.t - p.t) : 1;
    const a = p.a + (q.a - p.a) * u;
    const s = p.s + (q.s - p.s) * u;
    track[i * 4] = frame.ox + frame.dx * a + frame.dz * s;
    track[i * 4 + 1] = frame.oz + frame.dz * a - frame.dx * s;
    track[i * 4 + 2] = frame.rot + p.heading + (q.heading - p.heading) * u;
    track[i * 4 + 3] = p.v + (q.v - p.v) * u;
  }
  return { track, period: n * STEP };
}

export function boatAt(boat: HarborBoat, time: number, out: BoatPose): BoatPose {
  const { track, period } = boat.route;
  const last = track.length / 4 - 1;
  if (last === 0 || period === 0) {
    out.x = track[0]!;
    out.z = track[1]!;
    out.rot = track[2]!;
    out.speed = 0;
    return out;
  }
  const at = ((((time + boat.offset) % period) + period) % period) / STEP;
  const i = Math.min(last - 1, Math.floor(at));
  const u = at - i;
  const mix = (c: number): number => track[i * 4 + c]! + (track[(i + 1) * 4 + c]! - track[i * 4 + c]!) * u;
  out.x = mix(0);
  out.z = mix(1);
  out.rot = mix(2);
  out.speed = mix(3);
  return out;
}

const hullOf = (kind: BoatKind): "cargo" | "fish" | "ferry" => (kind === "sail" ? "fish" : kind);

/** Liegt der ganze Weg auf Wasser? Geprüft wird etwa alle zwei Sekunden Fahrt. */
export function routeOnWater(city: CityState, route: BoatRoute, kind: BoatKind): boolean {
  for (let i = 0; i < route.track.length / 4; i += 6) {
    const rot = route.track[i * 4 + 2]!;
    if (!boatHullOnWater(city, route.track[i * 4]!, route.track[i * 4 + 1]!, Math.sin(rot), Math.cos(rot), hullOf(kind))) return false;
  }
  return true;
}

function farFrom(route: BoatRoute, others: readonly BoatRoute[], gap: number): boolean {
  for (const other of others) {
    for (let i = 0; i < route.track.length / 4; i += 4) {
      for (let k = 0; k < other.track.length / 4; k += 4) {
        if (Math.hypot(route.track[i * 4]! - other.track[k * 4]!, route.track[i * 4 + 1]! - other.track[k * 4 + 1]!) < gap) return false;
      }
    }
  }
  return true;
}

/** Hält ein Punkt Abstand zu allen Routen? */
export function laneClear(lanes: readonly BoatRoute[], x: number, z: number, gap: number): boolean {
  for (const lane of lanes) {
    for (let i = 0; i < lane.track.length; i += 16) {
      if (Math.hypot(lane.track[i]! - x, lane.track[i + 1]! - z) < gap) return false;
    }
  }
  return true;
}

/** Liegeplatz in Hafenmaßen: so nah wie möglich am Ufer, höchstens 6 weiter draußen. */
function berthAlong(city: CityState, frame: Frame, side: number): number | null {
  const first = Math.max(CELL_SIZE / 2 + 0.3 + BOAT_HULL.cargo.length / 2, HARBOR_PIER_TIP_ALONG - BOAT_HULL.cargo.length / 2 + 1.2);
  for (const extra of [0, 1.5, 3, 4.5, 6]) {
    const a = first + extra;
    if (boatHullOnWater(city, frame.ox + frame.dx * a + frame.dz * side, frame.oz + frame.dz * a - frame.dx * side, frame.dx, frame.dz, "cargo")) return a;
  }
  return null;
}

/** Rundkurs der Besucher ab dem Moment des Anlegens. `out` = wie weit hinaus, `wide` = Breite der Runde. */
function visitorRoute(frame: Frame, berth: number, side: number, out: number, wide: number, count: number, rest = 0): BoatRoute {
  const hand = Math.sign(side);
  const arc = 11;
  const quarter = (arc * Math.PI) / 2;
  const back = 27;
  const swing = Math.acos(Math.max(0, 1 - wide / 60));
  const curve = 30 * swing;
  const reach = 60 * Math.sin(swing);
  const pilot = new Pilot(berth, side, Math.PI);
  pilot.wait(DOCK)
    .sail(back - berth, 0, -3.2)
    // Heck schwenkt vor die Pierspitze, Bug zeigt vom Pier weg; dann vorwärts auf See drehen
    .sail(quarter, -hand * (Math.PI / 2), -2.8).wait(0.8)
    .sail(quarter, -hand * (Math.PI / 2), 4);
  const start = back + arc * 2;
  const top = start + out;
  pilot.sail(out, 0, 5.6).sail((wide / 2) * Math.PI, hand * Math.PI, rest > 0 ? 0.3 : 5).wait(rest);
  const enter = back + reach;
  pilot.sail(Math.max(1, top - enter), 0, 5.6)
    .sail(curve, hand * swing, 4.6)
    .sail(curve, -hand * swing, 3.8)
    .sail(back - berth, 0, 0.1);
  // Übrige Zeit wartet das Schiff draußen auf Reede, bis der Platz wieder frei ist
  const period = count * (DOCK + CLEAR);
  if (rest === 0 && pilot.time < period) return visitorRoute(frame, berth, side, out, wide, count, period - pilot.time);
  const path = pilot.path;
  return bake(frame, path, Math.max(period, pilot.time));
}

/** Rundkurs um einen Punkt; Kutter stoppen unterwegs dreimal zum Fischen. */
function loopRoute(frame: Frame, a: number, s: number, ra: number, rs: number, speed: number, stops: number): BoatRoute {
  const length = 2 * Math.PI * Math.sqrt((ra * ra + rs * rs) / 2);
  const period = Math.round(length / speed / STEP) * STEP;
  const n = Math.round(period / STEP);
  const path: Local[] = [];
  for (let i = 0; i <= n; i += 1) {
    const u = i / n;
    const w = u * Math.PI * 2 - (stops ? (0.9 / stops) * Math.sin(u * Math.PI * 2 * stops) : 0);
    const rate = stops ? 1 - 0.9 * Math.cos(u * Math.PI * 2 * stops) : 1;
    path.push({ a: a + Math.cos(w) * ra, s: s + Math.sin(w) * rs, heading: Math.atan2(Math.cos(w) * rs, -Math.sin(w) * ra), t: u * period, v: speed * rate });
  }
  for (let i = 1; i < path.length; i += 1) {
    while (path[i]!.heading - path[i - 1]!.heading > Math.PI) path[i]!.heading -= Math.PI * 2;
    while (path[i]!.heading - path[i - 1]!.heading < -Math.PI) path[i]!.heading += Math.PI * 2;
  }
  return bake(frame, path, period);
}

export interface FleetWish {
  freighters: number;
  ferries: number;
  fishers: number;
  sailors: number;
}

/** `reefs`: Surfspots, um die alle Boote einen Bogen machen (Frachter nur, wenn es einen anderen Weg gibt). */
export function planHarbor(city: CityState, cell: number, wish: FleetWish, taken: BoatRoute[] = [], reefs: readonly { x: number; z: number }[] = []): HarborBoat[] {
  const calm = (route: BoatRoute): boolean => reefs.every((reef) => laneClear([route], reef.x, reef.z, 78));
  const frame = frameOf(city, cell);
  const boats: HarborBoat[] = [];
  const offset = berthSideOffset("cargo");
  const visitors: BoatKind[] = [...Array.from({ length: wish.ferries }, () => "ferry" as const), ...Array.from({ length: wish.freighters }, () => "cargo" as const)];

  // Besucherseite: die mit freiem Fahrwasser, sonst liegt nur der Stammfrachter da
  let side = 0;
  const berths = new Map([-1, 1].map((sign) => [sign, berthAlong(city, frame, sign * offset)] as const));
  search: for (const strict of [true, false]) for (const out of [32, 50, 76]) {
    for (const wide of [26, 20]) {
      for (const sign of [-1, 1]) {
        const berth = berths.get(sign);
        if (berth === null || berth === undefined || visitors.length === 0) continue;
        const route = visitorRoute(frame, berth, sign * offset, out, wide, visitors.length);
        if ((strict && !calm(route)) || !routeOnWater(city, route, "cargo") || !farFrom(route, taken, 9)) continue;
        side = sign;
        taken.push(route);
        visitors.forEach((kind, i) => boats.push({ kind, route, offset: (i * route.period) / visitors.length, wobble: i + 1 }));
        break search;
      }
    }
  }
  for (const sign of side ? [-side] : [1, -1]) {
    const berth = berths.get(sign);
    if (berth === null || berth === undefined) continue;
    const route = bake(frame, new Pilot(berth, sign * offset, 0).wait(STEP).path, STEP);
    taken.push(route);
    boats.unshift({ kind: "cargo", route, offset: 0, wobble: 0 });
    break;
  }

  const roam = (kind: "fish" | "sail", count: number, sizes: readonly (readonly [number, number])[], speed: number, stops: number): void => {
    if (count === 0) return;
    for (const [ra, rs] of sizes) {
      for (const a of [34, 48, 66, 90, 120, 160]) {
        for (const lateral of [0, 30, -30, 52, -52, 80, -80]) {
          const route = loopRoute(frame, a, lateral * (side || 1) * -1, ra, rs, speed, stops);
          if (!calm(route) || !routeOnWater(city, route, kind) || !farFrom(route, taken, 8)) continue;
          taken.push(route);
          for (let i = 0; i < count; i += 1) boats.push({ kind, route, offset: (i * route.period) / count, wobble: i * 1.7 + (kind === "sail" ? 3 : 5) });
          return;
        }
      }
    }
  };
  roam("fish", wish.fishers, [[13, 16], [9, 10]], 2.6, 3);
  roam("sail", wish.sailors, [[16, 26], [12, 14]], 3.2, 0);
  return boats;
}
