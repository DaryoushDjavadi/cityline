/**
 * More life where the player looks: strollers, joggers, dog walkers and cyclists around the camera, guests at café
 * tables in front of the shops. They are extras, not residents: they always keep to their block (round the corner
 * instead of over the road), so nobody has to wait for them. Only the surroundings of the camera are filled, a big
 * city costs as little as a small one.
 */
import * as THREE from "three";
import { ServiceKind, Zone, cellCoords, cellToWorld, isRoad, isWater, type CityState } from "../../../shared/src/index.ts";
import { box, compose, type Part } from "./models.ts";
import { STYLE } from "./modelStyle.ts";
import { BAG_COLORS, CURB, DOG_COLORS, UMBRELLA_COLORS, sideOf, type Vec } from "./pedLife.ts";

export interface Stroller {
  seed: number;
  kind: "walk" | "run" | "bike";
  child: boolean;
  /** Walks next to this one. */
  lead: Stroller | null;
  x: number;
  z: number;
  yaw: number;
  /** Metres walked, drives the gait. */
  dist: number;
  speed: number;
  /** Grows in and out instead of popping up. */
  grow: number;
  going: boolean;
  /** Stands and looks around for so long. */
  rest: number;
  cell: number;
  dir: Vec;
  side: 1 | -1;
  way: Vec[];
  umbrella: number;
  bag: number | null;
  dog: number | null;
}

export interface CafeTable { x: number; z: number; cell: number; yaw: number; look: number; guests: number; seed: number }

interface Block { cell: number; x: number; z: number; weight: number }

const DIRS: readonly Vec[] = [{ x: 0, z: 1 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: 0 }];

function mix(n: number): number {
  let h = n | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

export class StreetCrowd {
  readonly people: Stroller[] = [];
  readonly tables: CafeTable[] = [];
  private city: CityState | null = null;
  private blocks: Block[] = [];
  private near: Block[] = [];
  private nearSum = 0;
  private look = 0;
  private count = 0;
  private stamp = "";

  /** Which streets are lively, and where cafés put their tables out. Only when something was built. */
  plan(city: CityState, stamp: string): void {
    this.city = city;
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    this.blocks = [];
    this.tables.length = 0;
    const { width, height } = city;
    for (let cell = 0; cell < width * height; cell += 1) {
      const { x, y } = cellCoords(city, cell);
      if (city.zones[cell] === Zone.Commercial && city.levels[cell]! > 0) this.cafe(city, cell, x, y);
      if (!isRoad(city, cell) || isWater(city, cell)) continue;
      let weight = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const at = ny * width + nx;
          const service = city.services[at];
          if (service === ServiceKind.Park || service === ServiceKind.CityHall) weight += 3;
          else if (city.levels[at]! > 0) weight += (city.zones[at] === Zone.Commercial ? 1.4 : 0.8) * Math.min(3, 0.6 + city.levels[at]! * 0.5);
        }
      }
      if (weight < 1.2) continue;
      const world = cellToWorld(city, x, y);
      this.blocks.push({ cell, x: world.x, z: world.z, weight: Math.min(9, weight) });
    }
    for (const one of this.people) if (!isRoad(city, one.cell)) one.going = true;
    this.look = 0;
  }

  /** Two tables on the paving in front of the shop, left and right of its door. */
  private cafe(city: CityState, cell: number, x: number, y: number): void {
    const h = mix(cell * 53 + 11);
    if (h % 5 > 2) return;
    const door = DIRS.find((d) => {
      const nx = x + d.x;
      const ny = y + d.z;
      return nx >= 0 && ny >= 0 && nx < city.width && ny < city.height && isRoad(city, ny * city.width + nx);
    });
    if (!door) return;
    const world = cellToWorld(city, x, y);
    for (const side of [-1, 1]) {
      this.tables.push({
        x: world.x + door.x * 4.15 + door.z * side * 3.1, z: world.z + door.z * 4.15 - door.x * side * 3.1,
        cell, yaw: Math.atan2(door.x, door.z), look: h % 2, guests: (h >>> (side > 0 ? 5 : 8)) % 3, seed: h + side,
      });
    }
  }

  /** `share` 0..1 how many are out right now, `most` the budget of this device. */
  update(dt: number, focus: { x: number; z: number }, reach: number, share: number, most: number, rain: boolean, links: (cell: number) => readonly number[]): void {
    const city = this.city;
    if (!city) return;
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.6;
      this.near = this.blocks.filter((b) => Math.abs(b.x - focus.x) < reach && Math.abs(b.z - focus.z) < reach);
      this.nearSum = this.near.reduce((sum, b) => sum + b.weight, 0);
      const want = Math.round(Math.min(most, this.nearSum * 0.16) * share);
      for (const one of this.people) {
        if (Math.abs(one.x - focus.x) > reach * 1.35 || Math.abs(one.z - focus.z) > reach * 1.35) {
          one.grow = Math.min(one.grow, 0.01);
          one.going = true;
        }
      }
      let live = 0;
      for (const one of this.people) if (!one.going && ++live > want) one.going = true;
      for (let tries = 0; live < want && tries < 40; tries += 1) live += this.spawn(links, rain);
    }
    for (const one of this.people) {
      one.grow = Math.max(0, Math.min(1, one.grow + (one.going || one.lead?.going ? -dt : dt) * 1.6));
      if (one.lead) this.beside(one, dt);
      else this.walk(one, dt, links);
    }
    for (let i = this.people.length - 1; i >= 0; i -= 1) {
      const one = this.people[i]!;
      if (one.grow <= 0 && (one.going || one.lead?.going)) this.people.splice(i, 1);
    }
  }

  private spawn(links: (cell: number) => readonly number[], rain: boolean): number {
    if (this.near.length === 0) return 0;
    let pick = Math.random() * this.nearSum;
    const block = this.near.find((b) => (pick -= b.weight) <= 0) ?? this.near[0]!;
    const next = links(block.cell);
    if (next.length === 0) return 0;
    this.count += 1;
    const seed = mix(this.count * 7919 + 13);
    const to = this.dirTo(block.cell, next[seed % next.length]!);
    const roll = seed % 100;
    const kind = roll < 9 && !rain ? "run" : roll < 20 && !rain ? "bike" : "walk";
    const side = (seed >>> 5) % 2 ? 1 : -1;
    const n = sideOf(to, side);
    const one: Stroller = {
      seed, kind, child: kind === "walk" && roll > 90, lead: null, x: 0, z: 0, yaw: Math.atan2(to.x, to.z), dist: (seed % 50) / 9,
      speed: kind === "bike" ? 3.6 + (seed % 7) * 0.16 : kind === "run" ? 2.5 + (seed % 5) * 0.12 : 1.05 + (seed % 9) * 0.05,
      grow: 0, going: false, rest: 0, cell: block.cell, dir: to, side, way: [],
      umbrella: UMBRELLA_COLORS[(seed >>> 9) % UMBRELLA_COLORS.length]!, bag: kind === "walk" && (seed >>> 7) % 4 === 0 ? BAG_COLORS[(seed >>> 3) % BAG_COLORS.length]! : null,
      dog: kind === "walk" && (seed >>> 11) % 6 === 0 ? DOG_COLORS[(seed >>> 4) % DOG_COLORS.length]! : null,
    };
    const along = ((seed >>> 13) % 100) / 100 - 0.5;
    const off = this.lane(one);
    one.x = block.x + n.x * off + to.x * along * 6;
    one.z = block.z + n.z * off + to.z * along * 6;
    one.way = [{ x: block.x + n.x * off + to.x * 5, z: block.z + n.z * off + to.z * 5 }];
    this.people.push(one);
    if (kind !== "walk" || (seed >>> 15) % 5 > 1) return 1;
    const child = (seed >>> 17) % 3 === 0;
    this.people.push({ ...one, seed: mix(seed + 77), lead: one, child, bag: null, dog: null, way: [], umbrella: UMBRELLA_COLORS[(seed >>> 12) % UMBRELLA_COLORS.length]! });
    return 2;
  }

  /** Cyclists ride at the kerb, everybody else walks on the paving. */
  private lane(one: Stroller): number {
    return one.kind === "bike" ? 3.35 : CURB + ((one.seed >>> 6) % 5) * 0.09 - 0.12;
  }

  private dirTo(from: number, to: number): Vec {
    const width = this.city!.width;
    const step = to - from;
    return step === 1 ? DIRS[1]! : step === -1 ? DIRS[3]! : step === width ? DIRS[0]! : DIRS[2]!;
  }

  private walk(one: Stroller, dt: number, links: (cell: number) => readonly number[]): void {
    if (one.rest > 0) {
      one.rest -= dt;
      return;
    }
    let left = one.speed * dt;
    while (left > 0) {
      const goal = one.way[0];
      if (!goal) {
        if (!this.turn(one, links)) return;
        continue;
      }
      const dx = goal.x - one.x;
      const dz = goal.z - one.z;
      const d = Math.hypot(dx, dz);
      if (d <= left) {
        one.x = goal.x;
        one.z = goal.z;
        one.way.shift();
      } else {
        one.x += (dx / d) * left;
        one.z += (dz / d) * left;
      }
      if (d > 0.02) {
        const off = Math.atan2(dx, dz) - one.yaw;
        one.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 6);
      }
      const gone = Math.min(d, left);
      one.dist += gone;
      left -= Math.max(gone, 1e-4);
    }
  }

  /** At the edge of the next cell: hug the block. Round the inner corner, straight on, or round the outer corner. */
  private turn(one: Stroller, links: (cell: number) => readonly number[]): boolean {
    const city = this.city!;
    const cell = one.cell + one.dir.x + one.dir.z * city.width;
    const next = isRoad(city, cell) ? links(cell) : [];
    if (next.length === 0 || isWater(city, cell)) {
      // The road is gone or runs onto a bridge: turn round on the spot
      if (isRoad(city, one.cell) === false) one.going = true;
      one.dir = { x: -one.dir.x, z: -one.dir.z };
      one.side = -one.side as 1 | -1;
      const back = one.dir;
      const { x, y } = cellCoords(city, one.cell);
      const at = cellToWorld(city, x, y);
      const n = sideOf(back, one.side);
      const off = this.lane(one);
      one.way = [{ x: at.x + n.x * off + back.x * 5, z: at.z + n.z * off + back.z * 5 }];
      return !one.going;
    }
    const { x, y } = cellCoords(city, cell);
    const at = cellToWorld(city, x, y);
    const has = (d: Vec): boolean => next.includes(cell + d.x + d.z * city.width);
    const d1 = one.dir;
    const n1 = sideOf(d1, one.side);
    const off = this.lane(one);
    const d2 = has(n1) ? n1 : has(d1) ? d1 : has({ x: -n1.x, z: -n1.z }) ? { x: -n1.x, z: -n1.z } : { x: -d1.x, z: -d1.z };
    const n2 = sideOf(d2, one.side);
    const out = { x: at.x + n2.x * off + d2.x * 5, z: at.z + n2.z * off + d2.z * 5 };
    if (d2.x === d1.x && d2.z === d1.z) one.way = [out];
    else if (d2.x === -d1.x && d2.z === -d1.z) one.way = [{ x: at.x + n1.x * off + d1.x * off, z: at.z + n1.z * off + d1.z * off }, { x: at.x + n2.x * off + d1.x * off, z: at.z + n2.z * off + d1.z * off }, out];
    else one.way = [{ x: at.x + (n1.x + n2.x) * off, z: at.z + (n1.z + n2.z) * off }, out];
    one.cell = cell;
    one.dir = d2;
    if (one.kind === "walk" && mix(one.seed + cell) % 9 === 0) one.rest = 2 + (one.seed % 5);
    return true;
  }

  private beside(one: Stroller, dt: number): void {
    const lead = one.lead!;
    const n = sideOf(lead.dir, lead.side);
    const k = Math.min(1, dt * 5);
    one.x += (lead.x + n.x * 0.66 - one.x) * k;
    one.z += (lead.z + n.z * 0.66 - one.z) * k;
    one.yaw = lead.yaw;
    one.rest = lead.rest;
    one.dist = lead.dist + 0.4;
  }
}

/** Round table, two chairs and a parasol; guests sit left and right (x ±0.72). */
export function cafeGeometry(look: number): THREE.BufferGeometry {
  const { brick, cream, teal, plum, white, yellow } = STYLE;
  const main = look ? teal : brick;
  const parts: Part[] = [
    { shape: "cyl", x: 0, y: 0.66, z: 0, sx: 0.4, sy: 0.05, sz: 0.4, color: cream }, { shape: "cyl", x: 0, y: 0.34, z: 0, sx: 0.045, sy: 0.64, sz: 0.045, color: plum }, { shape: "cyl", x: 0, y: 0.03, z: 0, sx: 0.24, sy: 0.05, sz: 0.24, color: plum },
    { shape: "cyl", x: 0, y: 1.45, z: 0, sx: 0.03, sy: 1.6, sz: 0.03, color: white }, { shape: "cone", x: 0, y: 2.28, z: 0, sx: 1.25, sy: 0.42, sz: 1.25, color: main }, { shape: "cyl", x: 0, y: 2.05, z: 0, sx: 1.26, sy: 0.07, sz: 1.26, color: cream },
    { shape: "cyl", x: 0.14, y: 0.74, z: 0.1, sx: 0.05, sy: 0.1, sz: 0.05, color: white }, { shape: "cyl", x: -0.15, y: 0.74, z: -0.06, sx: 0.05, sy: 0.1, sz: 0.05, color: yellow },
  ];
  for (const side of [-1, 1]) {
    parts.push(box(side * 0.78, 0.4, 0, 0.36, 0.05, 0.36, main), box(side * 0.97, 0.66, 0, 0.05, 0.42, 0.36, main));
    for (const [dx, dz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]] as const) parts.push(box(side * 0.78 + dx, 0.19, dz, 0.04, 0.38, 0.04, plum));
  }
  return compose(parts);
}

/** City bike, drives towards +z, wheels on y = 0. Tinted per instance. */
export function bikeGeometry(): THREE.BufferGeometry {
  const { plum, cream } = STYLE;
  const tube = (y0: number, z0: number, y1: number, z1: number, color = 0xffffff): Part => box(0, (y0 + y1) / 2, (z0 + z1) / 2, 0.045, 0.045, Math.hypot(y1 - y0, z1 - z0), color, { rx: Math.atan2(y0 - y1, z1 - z0) });
  const parts: Part[] = [tube(0.3, -0.5, 0.33, 0), tube(0.33, 0, 0.72, 0.38), tube(0.33, 0, 0.72, -0.16), tube(0.7, -0.14, 0.72, 0.38), tube(0.3, 0.55, 0.92, 0.36), box(0, 0.95, 0.34, 0.5, 0.045, 0.045, plum), box(0, 0.76, -0.17, 0.15, 0.06, 0.26, plum), box(0, 0.33, 0, 0.3, 0.05, 0.08, plum), box(0, 0.86, 0.5, 0.3, 0.2, 0.2, 0xc08a52)];
  for (const z of [-0.5, 0.55]) {
    parts.push({ shape: "cyl", x: 0, y: 0.3, z, sx: 0.3, sy: 0.04, sz: 0.3, color: plum, rz: Math.PI / 2 }, { shape: "cyl", x: 0, y: 0.3, z, sx: 0.23, sy: 0.05, sz: 0.23, color: cream, rz: Math.PI / 2 });
  }
  return compose(parts);
}
