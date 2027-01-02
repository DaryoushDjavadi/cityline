/**
 * Example cities: one finished town per biome, with every building of the game, a full Erlebnispark, a ski area,
 * a harbour with boats, a monorail and residents who have jobs. They are built here from rules, not stored:
 * a player who opens one gets an own copy.
 *
 * Every step uses the normal build commands, so a town can never hold something a player could not build.
 */
import { skateSlope, skateparkCells } from "./skatepark.ts";
import { cleanRoom } from "./protocol.ts";
import { ISLE_SIZES, isleCode, isleName, type IsleSpec } from "./npcTowns.ts";
import { MONEYTOWN_ID } from "./moneytown.ts";
import { inBounds } from "./grid.ts";
import { applyCommand, canPlace, clearRuns, createCity, isRoad, isWater, nearRoad, skateparkProblem, tierparkCells } from "./city.ts";
import { SEA_SPECIES } from "./sea.ts";
import { ensureProgress } from "./progress.ts";
import { reliefPlan, townSpot, type ReliefPlan } from "./relief.ts";
import { buildShowPark } from "./showPark.ts";
import { refreshUtilities, stepSimulation } from "./sim.ts";
import { funparkYaw } from "./funpark.ts";
import { layRuns } from "./piste.ts";
import { isFunparkService, isSkiLiftStationFree, validateSkiLiftSpan } from "./ski.ts";
import { cellMiddle, stopProblem, trainProblem, type TrainLine } from "./monorail.ts";
import { isBeach, isCoastalLand, oceanMask } from "./terrain.ts";
import { HOUSE_UPGRADE_LIST } from "./construction.ts";
import { isWorkplace, jobOpenings, listAdults } from "./people.ts";
import { isPlant, windShare } from "./power.ts";
import type { BuildingId } from "./catalog.ts";
import { POST_SLOTS, POWER_BIT, ServiceKind, WATER_BIT, Zone, type BiomeId, type CityState, type Command, type ServiceId } from "./types.ts";

export interface ShowTown {
  id: string;
  biome: BiomeId;
  name: string;
  /** One line for the card in the lobby. */
  blurb: string;
  seed: number;
  /** Streets: distances between them (repeated outwards), half size of the town, share of streets left out. */
  cols: number[];
  rows: number[];
  rx: number;
  ry: number;
  gaps: number;
  /** How tall the middle grows (0 = village, 1 = skyline) and how many lots stay green. */
  tall: number;
  green: number;
}

export const SHOW_TOWNS: ShowTown[] = [
  { id: "schau-lindenau", biome: "temperate", name: "Lindenau", blurb: "Kleinstadt am Fluss mit krummen Gassen, Bauernhöfen und Bergen im Rücken.", seed: 11, cols: [3, 4, 5], rows: [4, 3, 5], rx: 17, ry: 12, gaps: 0.26, tall: 0.45, green: 0.2 },
  { id: "schau-gipfelbach", biome: "alpine", name: "Gipfelbach", blurb: "Skiort im Tal: drei Lifte, Hütten und Funpark, dazu ein Hafen am kalten Meer.", seed: 13, cols: [4, 3, 6], rows: [3, 4, 3], rx: 16, ry: 10, gaps: 0.34, tall: 0.2, green: 0.3 },
  { id: "schau-rotfels", biome: "arid", name: "Rotfels", blurb: "Boomtown in der Wüste: breite Raster, Hochhäuser und Kunstschnee am Tafelberg.", seed: 12, cols: [4], rows: [4], rx: 16, ry: 12, gaps: 0.06, tall: 0.8, green: 0.2 },
  { id: "schau-kokosbucht", biome: "tropical", name: "Kokosbucht", blurb: "Ferienort unter dem Vulkan mit langer Strandstraße, Hotels und Booten.", seed: 14, cols: [5, 3], rows: [3, 5], rx: 15, ry: 11, gaps: 0.22, tall: 0.6, green: 0.3 },
  { id: "schau-siebeninseln", biome: "archipelago", name: "Sieben Inseln", blurb: "Hafenstadt mit Brücken von Insel zu Insel und einem Dorf auf der Nachbarinsel.", seed: 15, cols: [3, 5, 4], rows: [5, 3], rx: 15, ry: 12, gaps: 0.2, tall: 0.5, green: 0.24 },
];

export const SHOW_TOWN_FUNDS = 10_000_000;

/** Room code of a ready-made town: everybody plays in the same one. */
export function showTownCode(town: ShowTown): string {
  return cleanRoom(town.name)!;
}

const READY_CODES = SHOW_TOWNS.map(showTownCode);

/** The ready-made town behind a room code, if it is one. */
export function readyTown(code: string): ShowTown | null {
  return SHOW_TOWNS[READY_CODES.indexOf(code)] ?? null;
}

/** Built by the game, not by a player (older copies carry a number): does not count for a profile. */
export function isReadyMade(code: string): boolean {
  return code === MONEYTOWN_ID || READY_CODES.includes(code.replace(/-\d+$/, ""));
}

export function showTown(id: string): ShowTown | null {
  return SHOW_TOWNS.find((town) => town.id === id) ?? null;
}

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
type Area = 0 | 1 | 2 | 3 | 4;
/** What a road cell belongs to; decides what grows along it. */
const AREA = { land: 0, core: 1, works: 2, coast: 3, village: 4 } as const;

class Builder {
  readonly city: CityState;
  readonly plan: ReliefPlan;
  readonly w: number;
  readonly h: number;
  readonly cx: number;
  readonly cy: number;
  readonly area: Uint8Array;
  readonly ocean: Uint8Array;
  /** Cells that must stay free (ski runs, the strip in front of the stations). */
  readonly keep: Uint8Array;
  readonly missing: string[] = [];
  readonly town: ShowTown;

  constructor(town: ShowTown) {
    this.town = town;
    this.city = createCity(undefined, undefined, { v: 2, biome: town.biome, seed: town.seed });
    const city = this.city;
    this.w = city.width;
    this.h = city.height;
    this.plan = reliefPlan(city.gen!, this.w, this.h);
    const spot = townSpot(city.gen!, this.w, this.h);
    this.cx = spot.x;
    this.cy = spot.y;
    this.area = new Uint8Array(this.w * this.h);
    this.keep = new Uint8Array(this.w * this.h);
    this.ocean = oceanMask(city);
    city.funds = 500_000_000;
    city.wood = 1_000_000;
    city.steel = 1_000_000;
    ensureProgress(city);
  }

  roll(i: number, salt: number): number {
    let v = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(salt + this.town.seed, 0x85ebca6b);
    v = Math.imul(v ^ (v >>> 15), 0x2c1b3c6d);
    v ^= v >>> 13;
    return ((v >>> 0) % 10007) / 10007;
  }

  run(command: Command): boolean {
    return applyCommand(this.city, command).ok;
  }

  dist(i: number, x = this.cx, y = this.cy): number {
    return Math.hypot((i % this.w) - x, Math.floor(i / this.w) - y);
  }

  /** Below 1 = inside the oval of the town. */
  inTown(i: number): number {
    return Math.hypot(((i % this.w) - this.cx) / this.town.rx, (Math.floor(i / this.w) - this.cy) / this.town.ry);
  }

  /** Steepest step to a neighbour in metres. */
  steep(i: number): number {
    const here = this.plan.field[i]!;
    let most = 0;
    for (const d of [1, -1, this.w, -this.w]) {
      const other = this.plan.field[i + d];
      if (other !== undefined) most = Math.max(most, Math.abs(other - here));
    }
    return most;
  }

  dry(i: number): boolean {
    return i >= 0 && i < this.city.terrain.length && !isWater(this.city, i) && !isBeach(this.city, i);
  }

  free(i: number): boolean {
    const c = this.city;
    return this.dry(i) && !this.keep[i] && !isRoad(c, i) && c.services[i] === 0 && c.zones[i] === 0 && c.levels[i] === 0;
  }

  // ------------------------------------------------------------------ streets

  layRoad(cells: number[], area: Area): void {
    for (const i of cells) {
      if (isRoad(this.city, i)) continue;
      if (this.run({ type: "road", cells: [i] })) this.area[i] = area;
    }
  }

  /** The town itself: irregular blocks inside an oval, only on dry and gentle ground. */
  core(): void {
    const { town, cx, cy, w } = this;
    const lines = (at: number, steps: number[], reach: number): number[] => {
      const out = [at];
      for (let k = 0, p = at; p < at + reach; k += 1) out.push((p += steps[k % steps.length]!));
      for (let k = 1, p = at; p > at - reach; k += 1) out.push((p -= steps[k % steps.length]!));
      return out.sort((a, b) => a - b);
    };
    const xs = lines(cx, town.cols, town.rx);
    const ys = lines(cy, town.rows, town.ry);
    const want = new Set<number>();
    const fits = (x: number, y: number): boolean => {
      if (x < 2 || y < 2 || x >= w - 2 || y >= this.h - 2) return false;
      const wobble = 0.86 + 0.28 * this.roll(Math.round(Math.atan2(y - cy, x - cx) * 3) + 40, 5);
      if (((x - cx) / town.rx) ** 2 + ((y - cy) / town.ry) ** 2 > wobble) return false;
      const i = y * w + x;
      return this.dry(i) && this.steep(i) < 3.2;
    };
    const stretch = (a: number, b: number, along: boolean, at: number): void => {
      const main = along ? at === cy : at === cx;
      if (!main && this.roll(a * 131 + at * 7 + (along ? 0 : 5000), 1) < town.gaps) return;
      for (let p = a; p <= b; p += 1) {
        const x = along ? p : at;
        const y = along ? at : p;
        if (fits(x, y)) want.add(y * w + x);
      }
    };
    for (const y of ys) for (let k = 0; k + 1 < xs.length; k += 1) stretch(xs[k]!, xs[k + 1]!, true, y);
    for (const x of xs) for (let k = 0; k + 1 < ys.length; k += 1) stretch(ys[k]!, ys[k + 1]!, false, x);
    // Short stubs look unfinished: cut dead ends back to the next crossing.
    for (let round = 0; round < 6; round += 1) {
      for (const i of [...want]) {
        const x = i % w;
        const y = Math.floor(i / w);
        if (x === cx || y === cy) continue;
        if ([1, -1, w, -w].filter((d) => want.has(i + d)).length <= 1) want.delete(i);
      }
    }
    // Only what hangs together with the middle.
    const seen = new Set<number>([cy * w + cx]);
    const queue = [cy * w + cx];
    for (let k = 0; k < queue.length; k += 1) {
      for (const d of [1, -1, w, -w]) {
        const n = queue[k]! + d;
        if (want.has(n) && !seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    this.layRoad(queue, AREA.core);
  }

  /**
   * Cheapest road from the existing network to one of the goal cells: avoids steep ground and corners, crosses
   * water on short bridges. `like` makes cells cheaper or dearer (used for the road along the beach).
   */
  route(goals: Iterable<number>, like?: (i: number) => number, from?: number): number[] | null {
    const { w, city } = this;
    const count = w * this.h;
    const goal = new Set<number>(goals);
    if (goal.size === 0) return null;
    const best = new Float64Array(count * 4).fill(Infinity);
    const back = new Int32Array(count * 4).fill(-1);
    const heap: [number, number][] = [];
    const push = (cost: number, state: number): void => {
      heap.push([cost, state]);
      for (let k = heap.length - 1; k > 0; ) {
        const up = (k - 1) >> 1;
        if (heap[up]![0] <= heap[k]![0]) break;
        [heap[up], heap[k]] = [heap[k]!, heap[up]!];
        k = up;
      }
    };
    const pop = (): [number, number] => {
      const top = heap[0]!;
      const last = heap.pop()!;
      if (heap.length > 0) {
        heap[0] = last;
        for (let k = 0; ; ) {
          let next = k * 2 + 1;
          if (next >= heap.length) break;
          if (next + 1 < heap.length && heap[next + 1]![0] < heap[next]![0]) next += 1;
          if (heap[k]![0] <= heap[next]![0]) break;
          [heap[k], heap[next]] = [heap[next]!, heap[k]!];
          k = next;
        }
      }
      return top;
    };
    for (let i = 0; i < count; i += 1) {
      if (from !== undefined ? i !== from : !isRoad(city, i)) continue;
      for (let d = 0; d < 4; d += 1) {
        best[i * 4 + d] = 0;
        push(0, i * 4 + d);
      }
    }
    while (heap.length > 0) {
      const [cost, state] = pop();
      if (cost > best[state]!) continue;
      const i = state >> 2;
      if (goal.has(i)) {
        const path: number[] = [];
        for (let s = state; s >= 0; s = back[s]!) path.push(s >> 2);
        return path.reverse();
      }
      const x = i % w;
      const y = Math.floor(i / w);
      for (let d = 0; d < 4; d += 1) {
        const nx = x + DIRS[d]![0];
        const ny = y + DIRS[d]![1];
        if (nx < 2 || ny < 2 || nx >= w - 2 || ny >= this.h - 2) continue;
        const n = ny * w + nx;
        const road = isRoad(city, n);
        const wet = isWater(city, n);
        if (!road && !wet && (this.keep[n] || city.services[n] || city.zones[n])) continue;
        const climb = Math.abs(this.plan.field[n]! - this.plan.field[i]!);
        if (!wet && climb > 16) continue;
        // No corners on a bridge.
        if (wet && (state & 3) !== d) continue;
        let step = road ? 0.5 : wet ? 3.4 : 1 + Math.max(0, climb - 1) * 0.9;
        if (isBeach(city, n)) step += 1.2;
        if (like && !road) step *= like(n);
        const turn = (state & 3) === d ? 0 : 2.2;
        const to = n * 4 + d;
        const total = cost + step + turn;
        if (total < best[to]!) {
          best[to] = total;
          back[to] = state;
          push(total, to);
        }
      }
    }
    return null;
  }

  around(i: number): number[] {
    const x = i % this.w;
    const y = Math.floor(i / this.w);
    return DIRS.filter(([dx, dy]) => inBounds(this.city, x + dx, y + dy)).map(([dx, dy]) => i + dx + dy * this.w);
  }

  connect(cells: number[], area: Area = AREA.land): boolean {
    const path = this.route(cells);
    if (!path) return false;
    this.layRoad(path, area);
    return true;
  }

  /** Best free and level rectangle; the score of its middle decides. */
  field(fw: number, fh: number, score: (i: number, height: number) => number | null, maxStep = 2.4): { x: number; y: number } | null {
    let best = -Infinity;
    let spot: { x: number; y: number } | null = null;
    for (let y = 3; y < this.h - fh - 3; y += 1) {
      for (let x = 3; x < this.w - fw - 3; x += 1) {
        const mid = (y + (fh >> 1)) * this.w + x + (fw >> 1);
        const s = score(mid, this.plan.field[mid]!);
        if (s === null || s <= best) continue;
        let ok = true;
        for (let dy = 0; dy < fh && ok; dy += 1) {
          for (let dx = 0; dx < fw; dx += 1) {
            const i = (y + dy) * this.w + x + dx;
            if (!this.free(i) || this.steep(i) > maxStep) {
              ok = false;
              break;
            }
          }
        }
        if (!ok) continue;
        best = s;
        spot = { x, y };
      }
    }
    return spot;
  }

  // ------------------------------------------------------------------ large places

  put(kind: ServiceId, i: number, extra: { rot?: number; summitCell?: number; liftModel?: number } = {}): boolean {
    if (!canPlace(this.city, i, "service", { kind, ...(extra.summitCell !== undefined ? { summitCell: extra.summitCell } : {}) })) return false;
    return this.run({ type: "service", index: i, kind, ...extra });
  }

  /** Three chairlifts on the best mountain, with huts, rental, snow cannons and a fun park beside the runs. */
  ski(): void {
    const { plan, w, city } = this;
    const order = Array.from({ length: plan.field.length }, (_, i) => i).filter((i) => plan.field[i]! > 14).sort((a, b) => plan.field[b]! - plan.field[a]!);
    const peaks: number[] = [];
    for (const i of order) {
      if (peaks.length >= 14) break;
      if (isSkiLiftStationFree(city, i) && peaks.every((p) => this.dist(i, p % w, Math.floor(p / w)) >= 7)) peaks.push(i);
    }
    const lifts: { valley: number; summit: number }[] = [];
    for (let model = 0; model < 3; model += 1) {
      const home = lifts[0];
      const pairs: { valley: number; summit: number; score: number }[] = [];
      for (const summit of peaks) {
        if (lifts.some((lift) => lift.summit === summit)) continue;
        const sx = summit % w;
        const sy = Math.floor(summit / w);
        for (let dy = -50; dy <= 50; dy += 2) {
          for (let dx = -50; dx <= 50; dx += 2) {
            const span = Math.hypot(dx, dy);
            if (span < 14 || span > 52 || !inBounds(city, sx + dx, sy + dy)) continue;
            const valley = (sy + dy) * w + sx + dx;
            if (!this.free(valley) || this.steep(valley) > 7 || plan.coast[valley]! < 4 || this.inTown(valley) < 1.6) continue;
            const gain = plan.field[summit]! - plan.field[valley]!;
            if (gain < 8) continue;
            // Long runs are the fun ones
            let score = gain + Math.min(span, 38) * 1.4 - Math.max(0, span - 38) * 1.5 - this.dist(valley) * 1.05 - this.steep(valley) * 2;
            // The other lifts start near the first one: one ski area, not three.
            if (home) {
              const apart = this.dist(valley, home.valley % w, Math.floor(home.valley / w));
              if (apart < 5) continue;
              score -= Math.abs(apart - 8) * 1.6;
              if (lifts.some((lift) => crosses(w, lift, { valley, summit }))) continue;
            }
            pairs.push({ valley, summit, score });
          }
        }
      }
      pairs.sort((a, b) => b.score - a.score);
      let tries = 0;
      const found = pairs.slice(0, 9000).find((pair) => {
        let clear = true;
        this.alongLift(pair, (i) => { if (isRoad(city, i) || city.terrain[i] === 1) clear = false; }, -2, 2);
        if (!clear || tries >= 260 || !validateSkiLiftSpan(city, pair.valley, pair.summit).ok) return false;
        tries += 1;
        return this.route(this.around(pair.valley).filter((i) => this.dry(i))) !== null;
      });
      if (!found || !this.put(ServiceKind.SkiLift, found.valley, { summitCell: found.summit, liftModel: model })) {
        this.missing.push(`Sessellift ${model + 1}`);
        continue;
      }
      lifts.push(found);
      if (!this.connect(this.around(found.valley).filter((i) => this.dry(i)))) this.missing.push("Straße zum Lift");
      // The run stays free of roads and houses.
      this.alongLift(found, (i) => { if (!isRoad(city, i)) this.keep[i] = 1; }, -2, 2);
    }
    // Houses keep clear of the bows as well, only the roads to the lifts may cross there
    if (this.town.biome !== "tropical") for (const lift of lifts) this.alongLift(lift, (i) => { if (!isRoad(city, i)) this.keep[i] = 1; }, -6, 2);
    const cannons: number[] = [];
    lifts.forEach((lift, k) => {
      const near = (i: number, reach: number): number[] => {
        const out: number[] = [];
        for (let dy = -reach; dy <= reach; dy += 1) for (let dx = -reach; dx <= reach; dx += 1) out.push(i + dx + dy * w);
        return out.filter((n) => n !== lift.valley && n !== lift.summit).sort((a, b) => this.steep(a) + this.dist(a, i % w, Math.floor(i / w)) - this.steep(b) - this.dist(b, i % w, Math.floor(i / w)));
      };
      const first = (kind: ServiceId, cells: number[]): boolean => cells.some((i) => (this.dry(i) && !isRoad(city, i)) && this.put(kind, i));
      if (!first(ServiceKind.SkiLodge, near(lift.valley, 3))) this.missing.push("Berghütte");
      if (k === 0) first(ServiceKind.SkiLodge, near(lift.summit, 3));
      if (k < 2) first(ServiceKind.SkiRental, near(lift.valley, 3));
      // Points beside the run: t along the lift, side in cells.
      const at = (t: number, side: number): number => {
        const x0 = lift.valley % w;
        const y0 = Math.floor(lift.valley / w);
        const vx = (lift.summit % w) - x0;
        const vy = Math.floor(lift.summit / w) - y0;
        const len = Math.hypot(vx, vy);
        return Math.round(y0 + vy * t + (vx / len) * side) * w + Math.round(x0 + vx * t - (vy / len) * side);
      };
      // One cannon every 90 m from bottom to top, so the whole run stays white
      const shots = Math.max(2, Math.round(Math.hypot((lift.valley % w) - (lift.summit % w), Math.floor(lift.valley / w) - Math.floor(lift.summit / w)) / 9));
      for (let shot = 0; shot < shots; shot += 1) {
        const spots = near(at((shot + 0.6) / shots, 2), 1).filter((i) => this.dry(i) && !isRoad(city, i));
        const cannon = spots.find((i) => this.put(ServiceKind.SnowCannon, i));
        if (cannon !== undefined) cannons.push(cannon);
      }
      const fun: ServiceId[] = [ServiceKind.FunparkKicker, ServiceKind.FunparkRail, ServiceKind.FunparkBox, ServiceKind.FunparkPipe];
      if (k < 2) fun.forEach((kind, n) => { if (!first(kind, near(at(0.72 - n * 0.16, -1.6), 1))) this.missing.push(`Funpark ${kind}`); });
    });
    this.quietCannons(cannons);
  }

  /** A running cannon whitens 180 m around it. In warm country the ones right in town stay off, so the runs are white and the streets are not. */
  quietCannons(cannons: number[]): void {
    if (this.town.biome === "alpine") return;
    cannons.sort((a, b) => this.dist(b) - this.dist(a));
    cannons.slice(1).forEach((i) => {
      if (this.dist(i) < this.town.rx) this.run({ type: "budget", index: i, value: 50 });
    });
  }

  alongLift(lift: { valley: number; summit: number }, visit: (i: number) => void, from: number, to: number): void {
    const { w } = this;
    const x0 = lift.valley % w;
    const y0 = Math.floor(lift.valley / w);
    const vx = (lift.summit % w) - x0;
    const vy = Math.floor(lift.summit / w) - y0;
    const len = Math.hypot(vx, vy);
    for (let s = 3.5; s <= len; s += 0.5) {
      for (let side = from; side <= to; side += 0.5) visit(Math.round(y0 + (vy / len) * s + (vx / len) * side) * w + Math.round(x0 + (vx / len) * s - (vy / len) * side));
    }
  }

  /** Harbour at the nearest shore and a road along the beach on both sides of it. */
  coast(): void {
    const { city, plan, w } = this;
    let harbour = -1;
    let best = Infinity;
    for (let i = 0; i < city.terrain.length; i += 1) {
      if (!isCoastalLand(city, i, this.ocean) || !canPlace(city, i, "service", { kind: ServiceKind.Harbor })) continue;
      // The open sea, not a river bank: surfing and boat trips start here.
      if (plan.coast[i]! > 3.2) continue;
      const d = this.dist(i) + this.steep(i) * 2;
      if (d < best) {
        best = d;
        harbour = i;
      }
    }
    if (harbour < 0) {
      this.missing.push("Hafen");
      return;
    }
    const inland = [...this.around(harbour)].filter((i) => !isWater(city, i)).sort((a, b) => plan.coast[b]! - plan.coast[a]!);
    this.keep[harbour] = 1;
    const quay = inland[0]!;
    this.connect([quay], AREA.coast);
    this.keep[harbour] = 0;
    if (!this.run({ type: "service", index: harbour, kind: ServiceKind.Harbor })) this.missing.push("Hafen");
    // The road follows the strip right behind the sand.
    const strip = (i: number) => this.dry(i) && this.steep(i) < 5 && plan.coast[i]! >= 2.2 && plan.coast[i]! <= 4.4;
    const hx = harbour % w;
    const hy = Math.floor(harbour / w);
    const ends: number[] = [];
    for (let i = 0; i < plan.coast.length; i += 1) {
      const d = this.dist(i, hx, hy);
      if (!strip(i) || d < 14 || d > 22) continue;
      ends.push(i);
    }
    ends.sort((a, b) => this.dist(b, hx, hy) - this.dist(a, hx, hy));
    const picked: number[] = [];
    for (const i of ends) {
      if (picked.length >= 2) break;
      if (picked.every((p) => this.dist(i, p % w, Math.floor(p / w)) > 20)) picked.push(i);
    }
    for (const end of picked) {
      const path = this.route([end], (i) => (strip(i) ? 0.35 : isWater(city, i) ? 2 : 1.6), quay);
      if (path) this.layRoad(path, AREA.coast);
    }
    for (let k = 0; k < 2; k += 1) this.run({ type: "sea", sea: { op: "build", harbor: harbour, who: k === 0 ? "Hafenmeisterei" : "Tauchschule" } });
    for (const boat of city.progress?.sea?.boats ?? []) boat.readyAt = city.tick;
  }

  /** Workshops, factories, power and water on a small grid of their own beside the town. */
  works(): void {
    let wide = 10;
    let spot = this.field(11, 9, (i) => {
      const d = this.dist(i);
      return d < this.town.rx + 5 || d > 46 ? null : -d;
    });
    if (!spot) {
      wide = 8;
      spot = this.field(9, 8, (i) => (this.dist(i) < this.town.rx ? null : -this.dist(i)), 5);
    }
    if (!spot) {
      this.missing.push("Gewerbegebiet");
      return;
    }
    const cells: number[] = [];
    for (let dx = 0; dx <= wide; dx += 1) for (const dy of [2, 6]) cells.push((spot.y + dy) * this.w + spot.x + dx);
    for (let dy = 2; dy <= 6; dy += 1) for (const dx of [0, wide / 2, wide]) cells.push((spot.y + dy) * this.w + spot.x + dx);
    this.connect(cells, AREA.land);
    this.layRoad(cells.filter((i) => this.free(i)), AREA.works);
  }

  airport(): void {
    const spot = this.field(7, 5, (i) => {
      const d = this.dist(i);
      return d < this.town.rx + 4 || d > 52 ? null : -Math.abs(d - 30);
    }) ?? this.field(5, 4, (i) => (this.dist(i) < this.town.rx ? null : -this.dist(i)), 5);
    if (!spot) {
      this.missing.push("Flughafen");
      return;
    }
    const anchor = (spot.y + 1) * this.w + spot.x + 3;
    for (let dx = -1; dx <= 1; dx += 1) for (let dy = 0; dy <= 1; dy += 1) this.keep[anchor + dx + dy * this.w] = 1;
    this.connect([anchor + this.w * 2, anchor - this.w]);
    if (!this.put(ServiceKind.Airport, anchor)) this.missing.push("Flughafen");
  }

  park(): void {
    const spot = this.field(5, 5, (i) => {
      const d = this.dist(i);
      return d < 6 || d > 40 ? null : -d;
    }) ?? this.field(5, 5, (i) => -this.dist(i), 6);
    if (!spot) {
      this.missing.push("Erlebnispark");
      return;
    }
    const middle = (spot.y + 2) * this.w + spot.x + 2;
    const lot: number[] = [];
    for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) lot.push(middle + dx + dy * this.w);
    for (const i of lot) this.keep[i] = 1;
    this.connect([middle + 2 * this.w, middle - 2 * this.w, middle + 2, middle - 2].filter((i) => this.dry(i)));
    this.parkAt = middle;
  }
  parkAt = -1;

  /** A village with farms around it, reached over a country road. */
  village(away: { x: number; y: number }[]): { x: number; y: number } | null {
    const spot = this.field(12, 7, (i, height) => {
      const d = this.dist(i);
      if (d < this.town.rx + 8 || d > 60 || height > 16) return null;
      const apart = away.reduce((least, other) => Math.min(least, this.dist(i, other.x, other.y)), 99);
      return apart < 18 ? null : -Math.abs(d - 32);
    }, 3) ?? this.field(9, 5, (i) => (this.dist(i) < this.town.rx + 4 || away.some((other) => this.dist(i, other.x, other.y) < 12) ? null : -this.dist(i)), 5);
    if (!spot) return null;
    const lane: number[] = [];
    for (let dx = 0; dx < 12; dx += 1) lane.push((spot.y + 3) * this.w + spot.x + dx);
    for (const dx of [3, 8]) for (let dy = 1; dy <= 5; dy += 1) lane.push((spot.y + dy) * this.w + spot.x + dx);
    this.connect(lane);
    // On narrow ground the lane is cut short where something else begins.
    this.layRoad(lane.filter((i) => this.free(i)), AREA.village);
    return { x: spot.x + 6, y: spot.y + 3 };
  }

  /** A neighbouring island, if there is one within reach: a bridge over and a small lane. */
  island(): void {
    const { city, w } = this;
    const seen = new Uint8Array(city.terrain.length);
    const flood = (start: number): number[] => {
      const out = [start];
      seen[start] = 1;
      for (let k = 0; k < out.length; k += 1) {
        for (const n of this.around(out[k]!)) {
          if (seen[n] || (isWater(city, n) && this.ocean[n])) continue;
          seen[n] = 1;
          out.push(n);
        }
      }
      return out;
    };
    flood(this.cy * w + this.cx);
    const others: number[][] = [];
    for (let i = 0; i < seen.length; i += 1) if (!seen[i] && !isWater(city, i)) others.push(flood(i));
    const good = others
      .map((cells) => cells.filter((i) => this.dry(i) && this.steep(i) < 4 && this.plan.coast[i]! >= 2))
      .filter((cells) => cells.length >= 24)
      .sort((a, b) => Math.min(...a.map((i) => this.dist(i))) - Math.min(...b.map((i) => this.dist(i))));
    for (const cells of good.slice(0, 2)) {
      if (!this.connect(cells)) continue;
      const mid = cells.reduce((sum, i) => [sum[0]! + (i % w), sum[1]! + Math.floor(i / w)], [0, 0]).map((v) => v / cells.length);
      const far = [...cells].sort((a, b) => this.dist(b, mid[0]!, mid[1]!) - this.dist(a, mid[0]!, mid[1]!));
      const path = this.route([far[0]!], (i) => (isWater(city, i) ? 9 : 1));
      if (path) this.layRoad(path, AREA.village);
    }
  }

  /** Leftover pieces of street without a connection to the town disappear again. */
  tidyRoads(): void {
    const { city } = this;
    const start = this.cy * this.w + this.cx;
    const seen = new Set<number>([start]);
    const queue = [start];
    for (const i of queue) {
      for (const n of this.around(i)) {
        if (!isRoad(city, n) || seen.has(n)) continue;
        seen.add(n);
        queue.push(n);
      }
    }
    for (let i = 0; i < city.roads.length; i += 1) if (isRoad(city, i) && !seen.has(i)) this.run({ type: "bulldoze", cells: [i] });
  }

  // ------------------------------------------------------------------ lots

  /** Free cells directly at a road, with the area of that road. */
  lots(): { i: number; area: Area; d: number }[] {
    const out: { i: number; area: Area; d: number }[] = [];
    for (let i = 0; i < this.city.terrain.length; i += 1) {
      if (!this.free(i) || this.steep(i) > 6) continue;
      let area = -1;
      for (const n of this.around(i)) if (isRoad(this.city, n) && !isWater(this.city, n)) area = Math.max(area, this.area[n] === AREA.land ? 0 : this.area[n]!);
      if (area >= 0) out.push({ i, area: area as Area, d: this.dist(i) });
    }
    return out;
  }

  /** Best free cell by score (no road required): Angelladen, Hochsitz, Deich, Blitzableiter. */
  putBest(kind: ServiceId, name: string, score: (i: number) => number): void {
    let best = -1;
    let top = -900;
    for (let i = 0; i < this.city.services.length; i += 1) {
      const s = score(i);
      if (s <= top) continue;
      if (!canPlace(this.city, i, "service", { kind })) continue;
      top = s;
      best = i;
    }
    if (best < 0 || !this.put(kind, best)) this.missing.push(name);
  }

  /** Puts a building on the lot with the best score; the same kind keeps its distance. */
  place(kind: ServiceId, name: string, count: number, score: (lot: { i: number; area: Area; d: number }) => number, apart = 9): void {
    const placed: number[] = [];
    for (let n = 0; n < count; n += 1) {
      const ranked = this.lots()
        .filter((lot) => placed.every((p) => this.dist(lot.i, p % this.w, Math.floor(p / this.w)) >= apart))
        .map((lot) => ({ i: lot.i, s: score(lot) }))
        .filter((lot) => lot.s > -900)
        .sort((a, b) => b.s - a.s);
      const spot = ranked.find((lot) => this.put(kind, lot.i));
      if (spot) placed.push(spot.i);
      else if (n === 0) this.missing.push(name);
    }
  }

  build(kind: BuildingId, i: number): boolean {
    return canPlace(this.city, i, "build") && this.run({ type: "build", kind, cells: [i] });
  }

  /** Level ground at a road on the edge of the town centre. */
  skatepark(): void {
    const { city } = this;
    let best = -1;
    let top = -Infinity;
    for (let i = 0; i < city.services.length; i += 1) {
      const d = this.dist(i);
      if (d > 34) continue;
      const cells = skateparkCells(city, i);
      if (!cells?.every((c) => this.free(c))) continue;
      const roads = cells.filter((c) => this.around(c).some((n) => isRoad(city, n))).length;
      if (roads === 0) continue;
      const place = Math.min(roads, 4) - Math.abs(d - 11) * 0.35;
      if (place <= top) continue;
      const score = place - skateSlope(city, i) * 1.5;
      if (score > top && !skateparkProblem(city, i)) [best, top] = [i, score];
    }
    if (best < 0 || !this.put(ServiceKind.Skatepark, best)) this.missing.push("Skatepark");
  }

  /** Meereswelt near the sea or the centre, with some fish already in the tank. */
  seaworld(): void {
    const { city } = this;
    const sea = city.progress?.sea;
    if (!sea) return void this.missing.push("Meereswelt");
    const fish = SEA_SPECIES.filter((s) => !s.reef && s.id !== "seeteufel").slice(0, 7);
    for (const s of fish) sea.book[s.id] = 2;
    const spots: { i: number; score: number }[] = [];
    for (let i = 0; i < city.services.length; i += 1) {
      const d = this.dist(i);
      if (d > 60 || !this.free(i)) continue;
      const cells = tierparkCells(city, i);
      if (!cells?.every((c) => this.free(c)) || !cells.some((c) => this.around(c).some((n) => isRoad(city, n)))) continue;
      const heights = cells.map((c) => this.plan.field[c]!);
      spots.push({ i, score: -Math.abs(d - 13) * 0.4 - (Math.max(...heights) - Math.min(...heights)) * 1.2 });
    }
    spots.sort((a, b) => b.score - a.score);
    const at = spots.find((spot) => canPlace(city, spot.i, "service", { kind: ServiceKind.Seaworld }));
    if (!at || !this.put(ServiceKind.Seaworld, at.i)) return void this.missing.push("Meereswelt");
    for (const s of fish) for (let k = 0; k < (s.school[1] > 4 ? 2 : 1); k += 1) sea.tank.push({ id: sea.seq++, species: s.id, by: "Tauchschule" });
  }

  services(small = false): void {
    const S = ServiceKind;
    if (small) {
      const near = (want: number) => (lot: { i: number; area: Area; d: number }) => (lot.area === AREA.core ? -Math.abs(lot.d - want) : -500 - lot.d);
      for (const [kind, want] of [[S.Supermarket, 2], [S.Clinic, 4], [S.Park, 3], [S.GasStation, 5], [S.Power, 9], [S.Water, 8]] as const) this.place(kind, "", 1, near(want));
      this.putBest(S.TackleShop, "", (i) => (isBeach(this.city, i) ? 8 : isCoastalLand(this.city, i, this.ocean) ? 4 : this.free(i) ? 1 : -999) - this.dist(i) * 0.05);
      return;
    }
    const core = (want: number) => (lot: { i: number; area: Area; d: number }) => (lot.area === AREA.core ? -Math.abs(lot.d - want) : -999);
    const works = (lot: { i: number; area: Area; d: number }) => (lot.area === AREA.works ? -this.roll(lot.i, 3) : -500 - lot.d);
    const coast = (lot: { i: number; area: Area; d: number }) => (lot.area === AREA.coast ? -lot.d : -400 - lot.d);
    this.place(S.Tourism, "Tourismuszentrum", 1, core(3));
    this.place(S.School, "Schule", 2, core(8), 12);
    this.place(S.University, "Universität", 1, core(9));
    this.place(S.Clinic, "Klinik", 2, core(6), 12);
    this.place(S.Police, "Polizei", 2, core(5), 13);
    this.place(S.Fire, "Feuerwehr", 2, core(7), 13);
    this.place(S.Supermarket, "Supermarkt", 2, core(5), 12);
    this.place(S.GasStation, "Tankstelle", 2, (lot) => (lot.area === AREA.core ? lot.d : lot.area === AREA.works ? 5 : -999), 14);
    this.place(S.Logistics, "Spedition", 1, works);
    this.place(S.Construction, "Baufirma", 1, works);
    this.place(S.Power, "Kraftwerk", 1, works);
    this.place(S.Water, "Wasserwerk", 1, works);
    this.place(S.Parking, "Parkplatz", 5, (lot) => (lot.area === AREA.core ? -Math.abs(lot.d - 7) : lot.area === AREA.coast ? -6 : -999), 8);
    this.place(S.Park, "Park", 8, (lot) => (lot.area === AREA.core ? -Math.abs(lot.d - 4) : lot.area === AREA.coast ? -5 : lot.area === AREA.village ? -8 : -999), 6);
    this.place(S.Butcher, "Metzgerei", 1, (lot) => (lot.area === AREA.core ? -Math.abs(lot.d - 6) : lot.area === AREA.village ? -8 : -999));
    this.putBest(S.TackleShop, "Angelladen", (i) => (isBeach(this.city, i) ? 8 : isCoastalLand(this.city, i, this.ocean) ? 4 : this.free(i) ? 1 : -999) - this.dist(i) * 0.05);
    this.putBest(S.HuntingStand, "Hochsitz", (i) => (this.free(i) && this.dist(i) > this.town.rx * 0.7 ? this.steep(i) * 0.4 + this.dist(i) * 0.08 : -999));
    this.putBest(S.Dike, "Deich", (i) => (isCoastalLand(this.city, i, this.ocean) || (this.free(i) && this.shore(i) >= 0) ? 10 - this.dist(i) * 0.04 : -999));
    this.putBest(S.LightningRod, "Blitzableiter", (i) => (this.free(i) && this.steep(i) < 4 ? -this.dist(i) * 0.2 : -999));
    // Kept free until the town has the rank for them.
    this.reserve = {
      hall: this.pick((lot) => (lot.area === AREA.core ? -lot.d : -999)),
      wheel: this.pick(coast),
      tower: this.pick((lot) => (lot.area === AREA.core ? -Math.abs(lot.d - 10) + this.plan.field[lot.i]! * 0.4 : -999)),
    };
  }
  reserve: { hall: number; wheel: number; tower: number } | null = null;

  pick(score: (lot: { i: number; area: Area; d: number }) => number): number {
    const best = this.lots().map((lot) => ({ i: lot.i, s: score(lot) })).sort((a, b) => b.s - a.s)[0];
    if (!best) return -1;
    this.keep[best.i] = 1;
    return best.i;
  }

  houses(): void {
    const { town } = this;
    const reach = Math.max(town.rx, town.ry);
    let malls = 0;
    let plants = 0;
    let towers = 0;
    for (const lot of this.lots().sort((a, b) => a.d - b.d)) {
      const a = this.roll(lot.i, 11);
      const b = this.roll(lot.i, 12);
      let kind: BuildingId | null = null;
      if (lot.area === AREA.core) {
        const d = lot.d / reach;
        if (d > 0.18 && a < town.green * (0.5 + d)) continue;
        if (d < 0.32) kind = b < 0.12 + town.tall * 0.1 && malls < 2 ? "mall" : b < 0.45 ? "office" : b < 0.6 ? "shop" : b < 0.6 + town.tall * 0.3 ? "tower" : "apartments";
        else if (d < 0.62) kind = b < 0.14 ? "shop" : b < 0.14 + town.tall * 0.2 ? "tower" : b < 0.6 ? "apartments" : "cottage";
        else kind = b < 0.09 ? "shop" : b < 0.09 + town.tall * 0.3 ? "apartments" : "cottage";
      } else if (lot.area === AREA.coast) {
        if (a < 0.38 + town.green * 0.4) continue;
        kind = b < 0.2 ? "shop" : b < 0.2 + town.tall * 0.35 ? "apartments" : "cottage";
      } else if (lot.area === AREA.village) {
        if (a < 0.42) continue;
        kind = b < 0.08 ? "shop" : "cottage";
      } else if (lot.area === AREA.works) {
        if (a < 0.12) continue;
        kind = b < 0.24 && plants < 4 ? "plant" : b < 0.6 ? "factory" : "workshop";
      } else if (a < 0.045) kind = "cottage";
      if (!kind || !this.build(kind, lot.i)) continue;
      if (kind === "mall") malls += 1;
      if (kind === "plant") plants += 1;
      if (kind === "tower") towers += 1;
    }
    // Every kind of building at least once, also in the small town.
    const swap = (from: number, to: BuildingId): void => {
      const c = this.city;
      const i = this.lotsBuilt(from).sort((p, q) => this.dist(p) - this.dist(q))[0];
      if (i === undefined) return;
      c.zones[i] = 0;
      c.levels[i] = 0;
      this.build(to, i);
    };
    if (towers === 0) swap(Zone.Residential, "tower");
    if (malls === 0) swap(Zone.Commercial, "mall");
    if (plants === 0) swap(Zone.Industrial, "plant");
  }

  lotsBuilt(zone: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.city.zones.length; i += 1) if (this.city.zones[i] === zone && this.city.levels[i]! > 0) out.push(i);
    return out;
  }

  /** Farms around the villages, a mine at the foot of the mountain, a lumber hut in the woods. */
  country(): void {
    const { plan } = this;
    const farms: number[] = [];
    for (const lot of this.lots().filter((lot) => (lot.area === AREA.village || lot.area === AREA.land) && lot.d > this.town.rx && plan.field[lot.i]! < 14 && this.steep(lot.i) < 2.5).sort((a, b) => b.area - a.area || this.roll(a.i, 21) - this.roll(b.i, 21))) {
      if (farms.length >= 7) break;
      if (farms.some((f) => this.dist(lot.i, f % this.w, Math.floor(f / this.w)) < 3)) continue;
      if (!this.build("farm", lot.i)) continue;
      farms.push(lot.i);
      const k = farms.length;
      for (const action of k % 3 === 0 ? ["livestock", "silo"] as const : k % 3 === 1 ? ["irrigation", "silo"] as const : ["irrigation"] as const) this.run({ type: "farm", index: lot.i, action });
    }
    if (farms.length === 0) this.missing.push("Bauernhof");
    const single = (kind: "mine" | "lumber", count: number, score: (i: number) => number): number[] => {
      const out: number[] = [];
      for (const lot of this.lots().filter((lot) => lot.area === AREA.land && lot.d > this.town.rx * 0.8).sort((a, b) => score(b.i) - score(a.i))) {
        if (out.length >= count) break;
        if (out.every((o) => this.dist(lot.i, o % this.w, Math.floor(o / this.w)) > 7) && this.build(kind, lot.i)) out.push(lot.i);
      }
      if (out.length === 0) this.missing.push(kind);
      return out;
    };
    for (const i of single("mine", 2, (c) => Math.min(plan.field[c]!, 40) + this.steep(c) * 3)) for (const action of ["shaft", "furnace", "foundry"] as const) this.run({ type: "mine", index: i, action });
    for (const i of single("lumber", 2, (c) => (plan.field[c]! > 3 && plan.field[c]! < 30 ? 10 : 0) + this.dist(c) * 0.1 + this.roll(c, 23) * 4)) for (const action of ["sawmill", "nursery", "timberyard"] as const) this.run({ type: "lumber", index: i, action });
  }

  landmarks(): void {
    const r = this.reserve;
    if (!r) return;
    for (const i of [r.hall, r.wheel, r.tower]) if (i >= 0) this.keep[i] = 0;
    // The rank comes with the residents; the town has them already.
    this.city.revision += 1;
    if (!this.put(ServiceKind.CityHall, r.hall)) this.missing.push("Rathaus");
    if (!this.put(ServiceKind.Wheel, r.wheel)) this.missing.push("Riesenrad");
    if (!this.put(ServiceKind.Tower, r.tower)) this.missing.push("Fernsehturm");
  }

  // ------------------------------------------------------------------ supply, light, train, people

  /** One of every other kind of plant: turbines where the wind blows, panels, a battery, coal away from the homes, and what floats. */
  energy(): void {
    const { city } = this;
    const homes = (i: number, reach: number): number => {
      let n = 0;
      for (let dy = -reach; dy <= reach; dy += 1) for (let dx = -reach; dx <= reach; dx += 1) {
        const at = i + dy * this.w + dx;
        if (city.zones[at] === Zone.Residential && city.levels[at]! > 0) n += 1;
      }
      return n;
    };
    const plan: [ServiceId, string, number, (i: number) => number][] = [
      [ServiceKind.WindTurbine, "Windrad", 3, (i) => (nearRoad(city, i) && this.free(i) && this.steep(i) < 7 ? windShare(city, i) * 40 - homes(i, 2) * 2 - this.dist(i) * 0.12 : -999)],
      [ServiceKind.CoalPlant, "Kohlekraftwerk", 1, (i) => (nearRoad(city, i) && this.free(i) && this.steep(i) < 3 ? -homes(i, 5) * 4 - this.dist(i) * 0.3 : -999)],
      [ServiceKind.SolarPark, "Solarpark", 2, (i) => (nearRoad(city, i) && this.free(i) && this.steep(i) < 2.4 ? -this.dist(i) * 0.4 - homes(i, 1) : -999)],
      [ServiceKind.Battery, "Batteriespeicher", 1, (i) => (nearRoad(city, i) && this.free(i) && this.steep(i) < 2.4 ? -this.dist(i) - homes(i, 1) : -999)],
      [ServiceKind.WavePlant, "Wellenkraftwerk", 1, (i) => (this.shore(i) >= 0 ? -this.dist(i) * 0.2 : -999)],
      [ServiceKind.HydroPlant, "Wasserkraftwerk", 1, (i) => (this.shore(i) >= 0 ? -this.dist(i) * 0.2 : -999)],
    ];
    for (const [kind, name, count, score] of plan) {
      const water = kind === ServiceKind.WavePlant || kind === ServiceKind.HydroPlant;
      const ranked: { i: number; s: number }[] = [];
      for (let i = 0; i < city.zones.length; i += 1) {
        if (isWater(city, i) !== water || city.services[i] !== 0) continue;
        const s = score(i);
        if (s > -900) ranked.push({ i, s });
      }
      ranked.sort((a, b) => b.s - a.s);
      const placed: number[] = [];
      for (const { i } of ranked) {
        if (placed.length >= count) break;
        if (placed.every((p) => this.dist(i, p % this.w, Math.floor(p / this.w)) >= 3) && this.put(kind, i)) placed.push(i);
      }
      // Some islands have neither river nor lake
      if (placed.length === 0 && kind !== ServiceKind.HydroPlant) this.missing.push(name);
    }
  }

  /** The nearest road within reach of a cable on the sea bed, -1 without one. */
  shore(i: number): number {
    let best = -1;
    let near = 99;
    for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) {
      const at = i + dy * this.w + dx;
      const d = Math.hypot(dx, dy);
      if (d < near && at >= 0 && at < this.city.roads.length && isRoad(this.city, at) && !isWater(this.city, at)) { best = at; near = d; }
    }
    return best;
  }

  /** Lines only where somebody needs them: from the plants outwards along the roads. */
  supply(): void {
    const { city } = this;
    const both = POWER_BIT | WATER_BIT;
    const needy = (): number[] => {
      const out: number[] = [];
      for (let i = 0; i < city.zones.length; i += 1) {
        const building = (city.zones[i] !== 0 && city.levels[i]! > 0) || (city.services[i] !== 0 && city.services[i] !== ServiceKind.Lamp && city.services[i]! < ServiceKind.SkiLift && !isRoad(city, i));
        if (building && (city.utility[i]! & both) !== both) out.push(i);
      }
      return out;
    };
    const plants = [...Array(city.services.length).keys()].filter((i) => isPlant(city.services[i]) || city.services[i] === ServiceKind.Battery || city.services[i] === ServiceKind.Water)
      .sort((a, b) => Number(isWater(city, a)) - Number(isWater(city, b)));
    // One tree of roads that starts at the plants and reaches every building.
    const parent = new Int32Array(city.roads.length).fill(-2);
    const queue: number[] = [];
    const root = this.around(plants[0]!).find((i) => isRoad(city, i));
    if (root === undefined) return;
    parent[root] = -1;
    queue.push(root);
    for (let k = 0; k < queue.length; k += 1) {
      for (const n of this.around(queue[k]!)) {
        if (parent[n] !== -2 || !isRoad(city, n)) continue;
        parent[n] = queue[k]!;
        queue.push(n);
      }
    }
    const rank = new Int32Array(city.roads.length).fill(1e9);
    queue.forEach((i, k) => { rank[i] = k; });
    const want = new Set<number>();
    const link = (building: number): void => {
      let at = (isWater(city, building) ? [this.shore(building)] : this.around(building)).filter((i) => rank[i]! < 1e9).sort((a, b) => (want.has(b) ? 1 : 0) - (want.has(a) ? 1 : 0) || rank[a]! - rank[b]!)[0];
      while (at !== undefined && at >= 0 && !want.has(at)) {
        want.add(at);
        at = parent[at]!;
      }
    };
    for (const i of plants) link(i);
    for (let pass = 0; pass < 14; pass += 1) {
      if (want.size > 0) this.run({ type: "line", cells: [...want] });
      refreshUtilities(city);
      const left = needy();
      if (left.length === 0) return;
      // Not everything at once: supplied houses pass it on to their neighbours.
      const step = pass > 9 ? 1 : 3;
      left.forEach((i, k) => { if (k % step === pass % step) link(i); });
    }
    const still = needy();
    if (still.length > 0) this.missing.push(`${still.length} Gebäude ohne Strom oder Wasser`);
  }

  lamps(): void {
    const { city, w } = this;
    for (let i = 0; i < city.roads.length; i += 1) {
      if (!isRoad(city, i) || isWater(city, i)) continue;
      const x = i % w;
      const y = Math.floor(i / w);
      const area = this.area[i];
      const main = area === AREA.core && (x === this.cx || y === this.cy);
      if (main ? (x + y) % 2 === 0 : area === AREA.core ? (x + y) % 5 === 0 : area === AREA.coast ? (x + y) % 3 === 0 : area === AREA.village && (x + y) % 4 === 0) this.put(ServiceKind.Lamp, i);
    }
  }

  /** Gardens, playgrounds and pitches on level gaps between the houses. */
  deco(): void {
    const { city, w } = this;
    let left = 36;
    for (let i = w * 2; i < city.zones.length - w * 2 && left > 0; i += 1) {
      const x = i % w;
      if (x < 2 || x >= w - 2 || !this.free(i) || this.steep(i) > 1.3 || city.lines[i] || city.pipes[i]) continue;
      let near = 0;
      let around = 0;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const at = i + dy * w + dx;
          if (!city.levels[at] || (city.zones[at] !== Zone.Residential && city.zones[at] !== Zone.Commercial)) continue;
          around += 1;
          if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) near += 1;
        }
      }
      if (near < 1 || around < 4 || this.roll(i, 53) > 0.6) continue;
      if (this.put((ServiceKind.DecoAllotment + Math.floor(this.roll(i, 59) * 6)) as ServiceId, i, { rot: Math.floor(this.roll(i, 61) * 4) })) left -= 1;
    }
  }

  /** The monorail: harbour, centre, Erlebnispark, on free cells beside the streets. */
  train(): void {
    const { city, w } = this;
    const harbour = city.services.indexOf(ServiceKind.Harbor);
    const near = (at: number, from: number, to: number): { x: number; z: number }[] => {
      if (at < 0) return [];
      const spots: { cell: number; d: number }[] = [];
      for (let dy = -to; dy <= to; dy += 1) for (let dx = -to; dx <= to; dx += 1) {
        const d = Math.hypot(dx, dy);
        if (d < from || d > to || !inBounds(city, (at % w) + dx, Math.floor(at / w) + dy)) continue;
        const cell = at + dx + dy * w;
        const p = cellMiddle(city, cell);
        if (!this.keep[cell] && stopProblem(city, p.x, p.z) === null && this.around(cell).some((i) => isRoad(city, i))) spots.push({ cell, d });
      }
      return spots.sort((a, b) => a.d - b.d).slice(0, 9).map(({ cell }) => cellMiddle(city, cell));
    };
    const ways = [near(harbour, 1, 9), near(this.cy * w + this.cx, 0, 9), near(this.parkAt, 2, 9)].filter((list) => list.length > 0);
    const lay = (stops: { x: number; z: number }[]): boolean => {
      const line: TrainLine = { id: 1, name: "Küstenbahn", points: stops.flatMap((p) => [p.x, p.z, 1]), loop: false, model: this.town.biome === "alpine" ? 3 : this.town.biome === "tropical" ? 1 : 0, color: 0 };
      return trainProblem(city, line) === null && this.run({ type: "train", id: 1, line });
    };
    if (ways.length === 3) for (const a of ways[0]!) for (const b of ways[1]!) for (const c of ways[2]!) if (lay([a, b, c])) return;
    for (let i = 0; i < ways.length; i += 1) for (let k = ways.length - 1; k > i; k -= 1) for (const a of ways[i]!) for (const b of ways[k]!) if (lay([a, b])) return;
    this.missing.push("Einschienenbahn");
  }

  /** Everybody works as close to home as possible. */
  jobs(): void {
    const { city, w } = this;
    const places: { i: number; open: number }[] = [];
    for (let i = 0; i < city.zones.length; i += 1) {
      if (!isWorkplace(city, i)) continue;
      const open = jobOpenings(city, i);
      if (open > 0) places.push({ i, open });
    }
    // Trainees for park jobs first.
    const people: { home: number; slot: number }[] = [];
    for (const home of this.lotsBuilt(Zone.Residential)) for (const adult of listAdults(city, home)) if (adult.workplace === null) people.push({ home, slot: adult.slot });
    people.sort((a, b) => this.roll(a.home * 8 + a.slot, 31) - this.roll(b.home * 8 + b.slot, 31));
    for (const person of people) {
      const px = person.home % w;
      const py = Math.floor(person.home / w);
      let best: { i: number; open: number } | null = null;
      let near = Infinity;
      for (const place of places) {
        if (place.open <= 0) continue;
        const d = Math.abs((place.i % w) - px) + Math.abs(Math.floor(place.i / w) - py);
        if (d < near) {
          near = d;
          best = place;
        }
      }
      if (!best) break;
      if (city.services[best.i] === ServiceKind.Tourism) {
        if (!this.run({ type: "hire", workplace: best.i, home: person.home, slot: person.slot })) best.open = 0;
        else best.open -= 1;
        continue;
      }
      city.posts[person.home * POST_SLOTS + person.slot] = best.i + 1;
      best.open -= 1;
    }
  }

  crews(): void {
    const { city } = this;
    const depot = city.services.indexOf(ServiceKind.Logistics);
    const firm = city.services.indexOf(ServiceKind.Construction);
    for (let k = 0; k < 4; k += 1) {
      if (depot >= 0) this.run({ type: "logistics", index: depot, action: "hire" });
      if (firm >= 0) this.run({ type: "construction", index: firm, action: "hire" });
    }
    const works = city.progress?.construction;
    if (!works) return;
    // Pools, solar roofs, pavilions, carports and greenhouses on every third small house.
    const homes = this.lotsBuilt(Zone.Residential).filter((i) => city.levels[i] === 1 && this.roll(i, 41) < 0.4);
    homes.forEach((home, k) => {
      const own = [HOUSE_UPGRADE_LIST[k % HOUSE_UPGRADE_LIST.length]!.id];
      if (!own.includes("garden") && k % 2 === 0) own.push("garden");
      if (k % 4 === 0) own.push(HOUSE_UPGRADE_LIST[(k + 2) % HOUSE_UPGRADE_LIST.length]!.id);
      works.upgrades[home] = own;
    });
  }

  plantsForDemand(): void {
    // One plant of each kind does not carry a whole town: add more until everybody has power and water.
    for (let k = 0; k < 6; k += 1) {
      let use = 0;
      for (let i = 0; i < this.city.zones.length; i += 1) if (this.city.levels[i]! > 0) use += this.city.levels[i]! * 6;
      const have = this.city.services.filter((kind) => kind === ServiceKind.Power).length;
      if (have * 420 > use * 1.15) return;
      const works = (lot: { i: number; area: Area; d: number }) => (lot.area === AREA.works ? 0 : lot.area === AREA.land && nearRoad(this.city, lot.i) ? -lot.d : -999);
      this.place(ServiceKind.Power, "Kraftwerk", 1, works, 0);
      this.place(ServiceKind.Water, "Wasserwerk", 1, works, 0);
    }
  }
}

/** Do two lifts cross each other on the map? */
function crosses(w: number, a: { valley: number; summit: number }, b: { valley: number; summit: number }): boolean {
  const p = (i: number) => [i % w, Math.floor(i / w)] as const;
  const side = (o: readonly [number, number], q: readonly [number, number], r: readonly [number, number]) => Math.sign((q[0] - o[0]) * (r[1] - o[1]) - (q[1] - o[1]) * (r[0] - o[0]));
  const [a0, a1, b0, b1] = [p(a.valley), p(a.summit), p(b.valley), p(b.summit)];
  return side(a0, a1, b0) !== side(a0, a1, b1) && side(b0, b1, a0) !== side(b0, b1, a1);
}

export interface ShowTownReport {
  missing: string[];
}

/** Builds one example city. Takes one to two seconds. */
export function createShowTown(id: string, report?: ShowTownReport): CityState {
  const town = showTown(id) ?? SHOW_TOWNS[0]!;
  const b = new Builder(town);
  const { city } = b;
  b.core();
  b.ski();
  b.coast();
  b.park();
  b.works();
  b.airport();
  const first = b.village([]);
  if (first) b.village([first]);
  if (town.biome === "archipelago" || town.biome === "tropical") b.island();
  b.tidyRoads();
  b.skatepark();
  b.seaworld();
  b.services();
  b.country();
  b.houses();
  b.plantsForDemand();
  for (let i = 0; i < b.keep.length; i += 1) if (b.parkAt >= 0 && Math.abs((i % b.w) - (b.parkAt % b.w)) <= 1 && Math.abs(Math.floor(i / b.w) - Math.floor(b.parkAt / b.w)) <= 1) b.keep[i] = 0;
  b.landmarks();
  if (b.parkAt < 0 || !b.put(ServiceKind.Tierpark, b.parkAt)) b.missing.push("Erlebnispark");
  b.energy();
  b.supply();
  b.lamps();
  b.train();
  b.deco();
  b.crews();
  b.jobs();
  city.food = 80;
  city.ore = 30;
  city.relaxed = true;
  city.snowDepth = 80;
  b.missing.push(...buildShowPark(city).missing);
  for (let k = 0; k < 4; k += 1) stepSimulation(city);
  city.funds = SHOW_TOWN_FUNDS;
  city.wood = 300;
  city.steel = 300;
  city.revision += 1;
  if (report) report.missing = b.missing;
  layRuns(city);
  clearRuns(city);
  // Night skiing: the first run has the full light show, the others plain floodlight
  let stages = 3;
  for (let i = 0; i < city.services.length; i += 1) {
    if (city.services[i] !== ServiceKind.SkiLift) continue;
    for (let k = 0; k < stages; k += 1) applyCommand(city, { type: "liftLight", index: i });
    stages = 1;
  }
  city.funds = SHOW_TOWN_FUNDS;
  // Jumps and rails point the way people ride, now that the runs have their final bows
  for (let i = 0; i < city.services.length; i += 1) {
    if (isFunparkService(city.services[i]!)) applyCommand(city, { type: "funpark", index: i, tune: { yaw: funparkYaw(city, i) } });
  }
  return city;
}

/** An island of computer people (npcTowns.ts). Small ones only get what a small place has. */
export function createIsle(spec: IsleSpec): CityState {
  const size = ISLE_SIZES[spec.size];
  if (spec.size === "w") {
    const city = createCity(undefined, undefined, { v: 2, biome: spec.biome, seed: spec.seed });
    ensureProgress(city);
    city.relaxed = true;
    city.snowDepth = spec.biome === "alpine" ? 80 : 0;
    return city;
  }
  const grown = 1 + spec.stage * 0.06;
  const streets = [[3, 4, 5], [4, 3, 6], [4], [5, 3], [3, 5, 4]];
  const rank = "vsmlx".indexOf(spec.size);
  const b = new Builder({
    id: isleCode(spec), biome: spec.biome, name: isleName(spec), blurb: "", seed: spec.seed, cols: streets[spec.seed % 5]!, rows: streets[(spec.seed >>> 4) % 5]!,
    rx: Math.round(size.rx * grown), ry: Math.round(size.ry * grown), tall: Math.min(1, size.tall + spec.stage * 0.04), green: size.green * (1 - spec.stage * 0.08), gaps: size.gaps,
  });
  const { city } = b;
  b.core();
  if (rank >= 2 && spec.biome === "alpine") b.ski();
  b.coast();
  if (rank >= 3) b.park();
  if (rank >= 1) b.works();
  if (rank >= 3) b.airport();
  if (rank >= 3) b.village([]);
  b.tidyRoads();
  if (rank >= 1) b.skatepark();
  if (rank >= 3) b.seaworld();
  b.services(rank < 2);
  if (rank >= 1) b.country();
  b.houses();
  b.plantsForDemand();
  if (b.parkAt >= 0) b.put(ServiceKind.Tierpark, b.parkAt);
  b.energy();
  b.supply();
  b.lamps();
  if (rank >= 3) b.train();
  b.deco();
  b.crews();
  b.jobs();
  city.food = 80;
  city.ore = 30;
  city.relaxed = true;
  city.snowDepth = spec.biome === "alpine" ? 80 : 0;
  for (let k = 0; k < 2; k += 1) stepSimulation(city);
  if (rank >= 2) layRuns(city);
  clearRuns(city);
  city.funds = SHOW_TOWN_FUNDS;
  city.revision += 1;
  return city;
}
