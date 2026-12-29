/**
 * Cars that flee and cars that follow, along the streets of the city. Pure movement, no drawing:
 * `Runaway` is the thief one stops, `Hunt` the patrol cars that are after somebody.
 */
import { cellCoords, cellIndex, cellToWorld, cityBlocked, inBounds, isRoad, worldToCell, type CityState } from "../../../shared/src/index.ts";

const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
const TURN = 3.4;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export const roadNeighbours = (city: CityState, cell: number): number[] => {
  const { x, y } = cellCoords(city, cell);
  const out: number[] = [];
  for (const [dx, dy] of SIDES) if (inBounds(city, x + dx, y + dy) && isRoad(city, cellIndex(city, x + dx, y + dy))) out.push(cellIndex(city, x + dx, y + dy));
  return out;
};

/** Road cell under or next to this place, -1 = none within `reach` cells. */
export function roadCellNear(city: CityState, x: number, z: number, reach = 6): number {
  const at = worldToCell(city, x, z);
  if (!at) return -1;
  for (let r = 0; r <= reach; r += 1) {
    let best = -1;
    let near = Infinity;
    for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !inBounds(city, at.x + dx, at.y + dy)) continue;
      const cell = cellIndex(city, at.x + dx, at.y + dy);
      if (!isRoad(city, cell)) continue;
      const w = cellToWorld(city, at.x + dx, at.y + dy);
      const d = (w.x - x) ** 2 + (w.z - z) ** 2;
      if (d < near) [near, best] = [d, cell];
    }
    if (best >= 0) return best;
  }
  return -1;
}

/** Cells from `from` to `to` along the road, both included; null = no way. */
export function roadWay(city: CityState, from: number, to: number, limit = 6000): number[] | null {
  if (from === to) return [from];
  const prev = new Map<number, number>([[to, -1]]);
  const queue = [to];
  for (let head = 0; head < queue.length && head < limit; head += 1) {
    for (const next of roadNeighbours(city, queue[head]!)) {
      if (prev.has(next)) continue;
      prev.set(next, queue[head]!);
      if (next !== from) { queue.push(next); continue; }
      const way = [from];
      for (let at = prev.get(from)!; at >= 0; at = prev.get(at)!) way.push(at);
      return way;
    }
  }
  return null;
}

/** Nothing tall between two places. */
export function seesFrom(city: CityState, ax: number, az: number, bx: number, bz: number): boolean {
  const far = Math.hypot(bx - ax, bz - az);
  const n = Math.ceil(far / 4);
  for (let i = 1; i < n; i += 1) if (cityBlocked(city, ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, 0.2)) return false;
  return true;
}

export class ChaseCar {
  speed = 0;
  constructor(public x: number, public z: number, public yaw: number) {}

  /** Drives towards a place; brakes for bends and does not go through houses. */
  drive(dt: number, tx: number, tz: number, top: number, city: CityState): void {
    const off = wrap(Math.atan2(tx - this.x, tz - this.z) - this.yaw);
    this.yaw = wrap(this.yaw + Math.max(-TURN * dt, Math.min(TURN * dt, off * Math.min(1, dt * 9))));
    const want = top * (1 - 0.72 * Math.min(1, Math.abs(off) / 1.1));
    this.speed += Math.max(-26 * dt, Math.min(9 * dt, want - this.speed));
    const go = this.speed * dt;
    const [nx, nz] = [this.x + Math.sin(this.yaw) * go, this.z + Math.cos(this.yaw) * go];
    if (!cityBlocked(city, nx, nz, 0.9) || cityBlocked(city, this.x, this.z, 0.9)) [this.x, this.z] = [nx, nz];
    else {
      // Scrapes along instead of standing in front of the wall
      this.speed *= Math.exp(-3 * dt);
      const far = Math.hypot(tx - this.x, tz - this.z) || 1;
      this.x += ((tx - this.x) / far) * Math.min(far, go * 0.6);
      this.z += ((tz - this.z) / far) * Math.min(far, go * 0.6);
    }
  }
}

export interface Hunter { x: number; z: number; speed: number }

/** The thief: always away from whoever follows, dead ends only if there is no other way. */
export class Runaway {
  readonly car: ChaseCar;
  /** 0 … 1: how nearly he is stopped. */
  held = 0;
  private from: number;
  private to: number;
  private bumped = 0;

  constructor(cell: number, city: CityState, private readonly top: number) {
    const { x, y } = cellCoords(city, cell);
    const at = cellToWorld(city, x, y);
    this.from = cell;
    this.to = roadNeighbours(city, cell)[0] ?? cell;
    const next = cellCoords(city, this.to);
    this.car = new ChaseCar(at.x, at.z, Math.atan2(next.x - x, next.y - y));
  }

  /** "bump" = just rammed, "caught" = that was it. */
  step(dt: number, city: CityState, me: Hunter): "bump" | "caught" | null {
    const { car } = this;
    const far = Math.hypot(me.x - car.x, me.z - car.z);
    const cell = cellCoords(city, this.to);
    const at = cellToWorld(city, cell.x, cell.y);
    if (Math.hypot(at.x - car.x, at.z - car.z) < 4.5 || !isRoad(city, this.to)) this.turnOff(city, me);
    const goal = cellToWorld(city, cellCoords(city, this.to).x, cellCoords(city, this.to).y);
    // Out of breath the longer somebody sits on his bumper
    const scared = far < 45 ? 0.9 : far < 90 ? 0.72 : 0.45;
    car.drive(dt, goal.x, goal.z, this.top * scared * (1 - this.held * 0.35), city);
    this.bumped -= dt;
    let news: "bump" | "caught" | null = null;
    if (far < 3.4 && this.bumped <= 0) {
      this.bumped = 1.1;
      this.held += 0.2;
      car.speed *= 0.55;
      news = "bump";
    }
    this.held = Math.max(0, Math.min(1, this.held + dt * (far < 9 ? 0.16 : -0.035)));
    return this.held >= 1 ? "caught" : news;
  }

  private turnOff(city: CityState, me: Hunter): void {
    const all = roadNeighbours(city, this.to);
    const ways = all.filter((cell) => cell !== this.from);
    const here = cellCoords(city, this.to);
    const came = cellCoords(city, this.from);
    let best = this.from;
    let most = -Infinity;
    for (const cell of ways) {
      const { x, y } = cellCoords(city, cell);
      const w = cellToWorld(city, x, y);
      const straight = x - here.x === here.x - came.x && y - here.y === here.y - came.y ? 5 : 0;
      const score = Math.hypot(w.x - me.x, w.z - me.z) + straight + this.room(city, cell, this.to) * 3;
      if (score > most) [most, best] = [score, cell];
    }
    [this.from, this.to] = [this.to, ways.length > 0 ? best : isRoad(city, this.from) ? this.from : roadCellNear(city, this.car.x, this.car.z)];
    if (this.to < 0) this.to = this.from;
  }

  /** How far the road goes on that way, at most ten cells. */
  private room(city: CityState, cell: number, back: number): number {
    const seen = new Set([back, cell]);
    const queue = [cell];
    for (let head = 0; head < queue.length && seen.size < 12; head += 1) for (const next of roadNeighbours(city, queue[head]!)) if (!seen.has(next)) { seen.add(next); queue.push(next); }
    return seen.size - 2;
  }
}

interface Patrol { car: ChaseCar; way: number[]; think: number; sees: boolean }
export const PATROLS_MAX = 3;
const GRAB = 6.5;

/** Patrol cars after the player. Shaken off when none of them has seen the player for a while. */
export class Hunt {
  readonly patrols: Patrol[] = [];
  /** 0 … 1 each. */
  away = 0;
  caught = 0;
  time = 0;
  private last = { x: 0, z: 0 };
  private bumped = 0;

  constructor(private readonly top: number) {}

  /** Another car joins, out of sight if there is a street like that. */
  private join(city: CityState, me: Hunter): void {
    const home = roadCellNear(city, me.x, me.z);
    if (home < 0) return;
    const seen = new Map([[home, 0]]);
    const queue = [home];
    const far: number[] = [];
    for (let head = 0; head < queue.length; head += 1) {
      const deep = seen.get(queue[head]!)!;
      if (deep >= 5) far.push(queue[head]!);
      if (deep >= 8) continue;
      for (const next of roadNeighbours(city, queue[head]!)) if (!seen.has(next)) { seen.set(next, deep + 1); queue.push(next); }
    }
    const pick = far.length > 0 ? far[(this.patrols.length * 7 + Math.floor(this.time * 3)) % far.length]! : queue[queue.length - 1]!;
    const { x, y } = cellCoords(city, pick);
    const at = cellToWorld(city, x, y);
    this.patrols.push({ car: new ChaseCar(at.x, at.z, Math.atan2(me.x - at.x, me.z - at.z)), way: [], think: 0, sees: true });
  }

  get near(): number { return this.patrols.reduce((least, { car }) => Math.min(least, Math.hypot(car.x - this.last.x, car.z - this.last.z)), Infinity); }

  step(dt: number, city: CityState, me: Hunter): "bump" | "caught" | "away" | null {
    this.time += dt;
    const want = this.time > 34 ? 3 : this.time > 13 ? 2 : 1;
    if (this.patrols.length < Math.min(PATROLS_MAX, want)) this.join(city, me);
    let seen = false;
    let close = Infinity;
    for (const patrol of this.patrols) {
      const { car } = patrol;
      const far = Math.hypot(me.x - car.x, me.z - car.z);
      close = Math.min(close, far);
      if ((patrol.think -= dt) <= 0) {
        patrol.think = 0.35 + 0.05 * this.patrols.indexOf(patrol);
        patrol.sees = far < 22 || (far < 85 && seesFrom(city, car.x, car.z, me.x, me.z));
        if (patrol.sees) this.last = { x: me.x, z: me.z };
        const from = roadCellNear(city, car.x, car.z, 3);
        const to = roadCellNear(city, this.last.x, this.last.z);
        patrol.way = from >= 0 && to >= 0 ? (roadWay(city, from, to) ?? []).slice(1) : [];
      }
      seen ||= patrol.sees;
      let [tx, tz] = [this.last.x, this.last.z];
      if (far > 13 && patrol.way.length > 0) {
        const cell = cellCoords(city, patrol.way[0]!);
        const at = cellToWorld(city, cell.x, cell.y);
        if (patrol.way.length > 1 && Math.hypot(at.x - car.x, at.z - car.z) < 5) patrol.way.shift();
        [tx, tz] = [at.x, at.z];
      }
      const rush = far > 60 ? 1.05 : far < 9 ? Math.max(0.25, Math.min(0.95, (Math.abs(me.speed) + 3) / this.top)) : 0.94;
      if (Math.hypot(tx - car.x, tz - car.z) > 2) car.drive(dt, tx, tz, this.top * (patrol.sees ? rush : 0.62), city);
      else car.speed *= Math.exp(-4 * dt);
      // They do not drive through one another
      for (const other of this.patrols) {
        if (other === patrol) continue;
        const gap = Math.hypot(other.car.x - car.x, other.car.z - car.z);
        if (gap > 0.01 && gap < 3) {
          car.x -= ((other.car.x - car.x) / gap) * (3 - gap) * 0.3;
          car.z -= ((other.car.z - car.z) / gap) * (3 - gap) * 0.3;
        }
      }
      // Nor through the player
      if (far > 0.01 && far < 2.3) {
        car.x -= ((me.x - car.x) / far) * (2.3 - far);
        car.z -= ((me.z - car.z) / far) * (2.3 - far);
        car.speed *= 0.8;
      }
    }
    const boxed = close < GRAB && Math.abs(me.speed) < 5;
    this.caught = Math.max(0, Math.min(1, this.caught + dt * (boxed ? 0.42 : -0.25)));
    this.away = seen ? Math.max(0, this.away - dt * 0.5) : Math.min(1, this.away + dt / 8);
    if (this.caught >= 1) return "caught";
    if (this.away >= 1) return "away";
    this.bumped -= dt;
    if (close < 2.8 && this.bumped <= 0) {
      this.bumped = 1.2;
      return "bump";
    }
    return null;
  }
}
