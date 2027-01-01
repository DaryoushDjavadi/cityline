/** How a skateboard rolls, jumps, grinds and falls. Works on a height function and a list of edges, no drawing, no DOM. */
import { sportLevel } from "./sportLevel.ts";
import type { SkateLine } from "../../../shared/src/index.ts";
import { BoardSpin, judgeSpinLanding } from "./boardSpin.ts";
import { BoardTurn, GrindMoves, GrindSpin, grindName, grindStick } from "./boardStick.ts";
import type { SkateTrick } from "./skateTricks.ts";

export interface SkateWorld {
  height(x: number, z: number): number;
  /** Grass and sand slow the wheels down. */
  rough(x: number, z: number): boolean;
  /** Houses, trees, water. */
  blocked(x: number, z: number): boolean;
  lines: readonly SkateLine[];
}

export interface SkateInput {
  /** -1 left … 1 right. */
  steer: number;
  /** -1 brake … 1 push harder. */
  push: number;
  /** Knees bent: pumps speed in the transitions. */
  crouch: boolean;
  grab: boolean;
  /** Right stick: the board across under the feet, -1 left … 1 right. */
  turn?: number;
  /** Manual on the ground, coping grind above a ramp. */
  hold: boolean;
}

export type SkateMode = "ground" | "air" | "grind" | "crash";
export type SkateEvent =
  | { type: "pop"; nollie: boolean }
  | { type: "trick"; name: string; points: number }
  | { type: "land"; clean: boolean; hard: number }
  | { type: "grind"; name: string; change?: "new" | "again" }
  | { type: "manual" }
  | { type: "steady" }
  | { type: "bail"; why: string };

export const SKATE_G = 11;
const CRUISE = 5.2;
const FAST = 9;
const LIMIT = 14;
/** Half the width of a rider, and what counts as a wall beside it. Ramps of any steepness stay below. */
const BODY = 0.34;
const HIGH = 1.45;
/** Steeper than this is a wall and not a ramp. */
const WALL = 4.6;
const SUB = 1 / 180;
export const CRASH_SECONDS = 1.7;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

interface Grind { line: SkateLine; dir: 1 | -1; at: number; len: number; v: number; name: string;
  /** How the board lay when it got on; it stays like that until the right stick moves it. */
  rest: number;
  /** Came from the left of the way (1) or the right (-1). */
  side: number;
  /** Standing still on the coping: way back down, seconds so far. */
  stall?: { nx: number; nz: number; time: number; tail: boolean } }
/** Longest stall; after that the board tips back into the ramp by itself. */
const STALL = 1.5;

export class SkateBody {
  x = 0;
  y = 0;
  z = 0;
  /** Way of travel, 0 = +z. */
  yaw = 0;
  /** Speed along the surface. */
  speed = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  mode: SkateMode = "ground";
  /** Rolling with the tail first. */
  fakie = false;
  readonly spin = new BoardSpin();
  /** Trick of the board under the feet. */
  flip: { trick: SkateTrick; at: number } | null = null;
  airTime = 0;
  /** Out of a steep ramp: way back into it. */
  vert: { nx: number; nz: number; time: number; over?: boolean } | null = null;
  grind: Grind | null = null;
  manual = false;
  /** -1..1, beyond it the rider falls. */
  balance = 0;
  /** The board across under the feet: right stick, in the air and on edges. */
  readonly turn = new BoardTurn();
  readonly grindSpin = new GrindSpin();
  private readonly moves = new GrindMoves();
  private shifty = 0;
  private wobble = 0;
  private balanceTime = 0;
  crashTime = 0;
  /** Slope along and across the way of travel. */
  rise = 0;
  tilt = 0;
  events: SkateEvent[] = [];
  grabbing = false;
  private grabTime = 0;
  private cool = 0;
  private safe = { x: 0, z: 0, yaw: 0 };
  private time = 0;
  private dice = 11;

  constructor(public world: SkateWorld) {}

  place(x: number, z: number, yaw: number): void {
    this.x = x;
    this.z = z;
    this.y = this.world.height(x, z);
    this.yaw = yaw;
    this.speed = 0;
    this.vx = this.vy = this.vz = 0;
    this.mode = "ground";
    this.spin.reset();
    this.turn.reset();
    this.flip = null;
    this.vert = null;
    this.grind = null;
    this.manual = false;
    this.grabbing = false;
    this.balance = 0;
    this.crashTime = 0;
    this.fakie = false;
    this.safe = { x, z, yaw };
  }

  private steering = 0;
  /** Jumped off a rail: it does not catch the board again before this time. */
  private offRail = -1;

  step(dt: number, input: SkateInput): void {
    this.steering = input.steer;
    const n = Math.max(1, Math.ceil(Math.min(dt, 0.1) / SUB));
    const h = Math.min(dt, 0.1) / n;
    for (let i = 0; i < n; i += 1) {
      this.time += h;
      this.cool = Math.max(0, this.cool - h);
      if (this.mode === "ground" || this.mode === "crash") this.turn.step(h, 0);
      if (this.mode === "ground") this.roll(h, input);
      else if (this.mode === "air") this.fly(h, input);
      else if (this.mode === "grind") this.slide(h, input);
      else this.tumble(h);
    }
  }

  /** Jump off the tail. False when there is nothing to jump from; a flick in the air starts the board trick alone. */
  pop(power: number, trick: SkateTrick | null, nollie: boolean): boolean {
    if (this.mode === "crash") return false;
    if (this.mode === "air") {
      if (!trick || this.flip || this.grabbing) return false;
      this.flip = { trick, at: 0 };
      return true;
    }
    const jump = 2.9 + power * 1.9;
    if (this.mode === "grind") {
      const { stall } = this.grind!;
      const from = this.speed;
      this.leaveGrind(jump * (stall ? 1.1 : 0.9));
      if (stall) this.offCoping(stall);
      else {
        // Steering sideways pops off the rail to that side; straight ollie stays aligned for mid-grind 180 + re-grind
        if (Math.abs(this.steering) > 0.25) {
          const rx = -Math.cos(this.yaw);
          const rz = Math.sin(this.yaw);
          const side = Math.sign(this.steering);
          const away = 1.4 + 1.8 * Math.max(0, Math.abs(this.steering) - 0.25);
          this.vx += rx * side * away;
          this.vz += rz * side * away;
          this.offRail = this.time + 0.45;
        } else {
          this.cool = 0.16;
        }
        this.speed = Math.max(from, 1);
      }
    } else {
      const cp = 1 / Math.hypot(1, this.rise);
      const back = this.wayBack(this.rise, this.tilt);
      const steep = Math.hypot(this.rise, this.tilt) > 1.1 && this.rise > 0.6 && this.speed * this.rise * cp > 2;
      // Below the lip of a spine a jump goes across as well, not past the second ramp
      const over = (steep || (this.rise > 0.3 && this.speed > 3)) && this.dropsBehind(back);
      this.takeOff(cp);
      if (over) this.goOver(back, jump * 0.45);
      else if (steep) this.goVert(back);
      if (!over) this.vy += jump * (steep ? 0.45 : 1);
    }
    this.manual = false;
    this.events.push({ type: "pop", nollie });
    this.flip = trick ? { trick, at: 0 } : null;
    if (!trick) this.events.push({ type: "trick", name: nollie ? "Nollie" : "Ollie", points: 60 });
    return true;
  }

  // ---------------------------------------------------------------- rolling

  /** Slope in a direction. Vertical sides of boxes and decks do not count, those are walls. */
  private slope(dx: number, dz: number): number {
    const e = 0.1;
    const y = this.world.height(this.x, this.z);
    const front = (this.world.height(this.x + dx * e, this.z + dz * e) - y) / e;
    const back = (y - this.world.height(this.x - dx * e, this.z - dz * e)) / e;
    if (Math.abs(front) > WALL) return Math.abs(back) > WALL ? 0 : back;
    if (Math.abs(back) > WALL) return front;
    // At a lip the way up counts, not the deck behind it
    return back - front > 0.8 ? back : (front + back) / 2;
  }

  private roll(h: number, input: SkateInput): void {
    const w = this.world;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const rise = (this.rise = this.slope(fx, fz));
    const tilt = (this.tilt = this.slope(fz, -fx));
    const cp = 1 / Math.hypot(1, rise);
    const flat = Math.abs(rise) < 0.22 && Math.abs(tilt) < 0.4;
    const rough = w.rough(this.x, this.z);
    let a = -SKATE_G * rise * cp;
    if (input.push < -0.25) a -= 9 * -input.push;
    else if (flat && !this.manual) {
      const want = rough ? 3 : input.push > 0.25 ? CRUISE + (FAST - CRUISE) * input.push : CRUISE;
      if (this.speed < want) a += rough ? 4 : 5.5;
    }
    if (input.crouch && Math.abs(rise) > 0.25 && this.speed < LIMIT) a += 3.2;
    a -= rough ? 1.2 + this.speed * 0.5 : 0.12 + this.speed * 0.02;
    this.speed += a * h;
    if (this.speed < 0) {
      if (flat || input.push < -0.25) this.speed = 0;
      if (Math.abs(rise) > 0.05) {
        // Out of steam on the ramp: roll back the other way round
        this.speed = Math.max(0.05, -this.speed);
        this.yaw += Math.PI;
        this.fakie = !this.fakie;
        return;
      }
    }
    this.speed = Math.min(LIMIT, this.speed);
    // The ramp turns the board downhill, the stick turns it where the rider wants
    this.yaw += (-input.steer * (3.1 / (1 + this.speed * 0.06)) + ((-SKATE_G * tilt) / (1 + tilt * tilt)) * (0.5 / Math.max(2.5, this.speed))) * h;

    this.holdManual(h, input, flat);
    if ((this.mode as SkateMode) === "crash") return;

    const go = this.speed * cp * h;
    const nx = this.x + fx * go;
    const nz = this.z + fz * go;
    const next = w.height(nx, nz);
    if (next - this.y > 0.05 + go * 3.7 || w.blocked(nx, nz) || w.height(nx + fx * BODY, nz + fz * BODY) - next > HIGH) {
      if (this.speed > 5.5 * sportLevel.ease) this.bail("Dagegen gefahren");
      else {
        this.yaw += Math.PI;
        this.speed *= 0.3;
        this.fakie = !this.fakie;
      }
      return;
    }
    const up = this.speed * rise * cp;
    if (up - (next - this.y) / h > 1.9) {
      const back = this.wayBack(rise, tilt);
      const steep = Math.hypot(rise, tilt) > 1.9 && up > 2.6;
      const over = steep && input.push > 0.3 && this.dropsBehind(back);
      this.takeOff(cp);
      if (over) this.goOver(back, 0);
      else if (steep) this.goVert(back);
      return;
    }
    this.x = nx;
    this.z = nz;
    this.y = next;
    // Shoulders beside a high wall: slide along it instead of through it
    for (const side of [BODY, -BODY]) {
      if (w.height(nx + fz * side, nz - fx * side) - next <= HIGH) continue;
      const sx = nx - fz * side * 0.12;
      const sz = nz + fx * side * 0.12;
      if (Math.abs(w.height(sx, sz) - next) > 0.1) continue;
      this.x = sx;
      this.z = sz;
      this.y = w.height(sx, sz);
    }
    if (flat && !rough && this.speed > 1) this.safe = { x: this.x, z: this.z, yaw: this.yaw };
  }

  private holdManual(h: number, input: SkateInput, flat: boolean): void {
    const on = input.hold && flat && this.speed > 1.4;
    if (on && !this.manual) {
      this.manual = true;
      this.startBalance();
      this.events.push({ type: "manual" });
    } else if (!on && this.manual) {
      this.manual = false;
      this.events.push({ type: "steady" });
    }
    if (this.manual && this.lose(h, input.push || input.steer)) this.bail("Aus dem Manual gekippt");
  }

  private startBalance(): void {
    this.balance = (this.rnd() - 0.5) * 0.3;
    this.wobble = 0;
    this.balanceTime = 0;
  }

  /** True when the rider tips over: + = right or forwards, the stick to the other side holds it. Harder the longer it lasts. */
  private lose(h: number, against: number): boolean {
    this.balanceTime += h;
    const hard = (0.6 + this.balanceTime * 0.42) / sportLevel.ease ** 2;
    this.wobble += (this.balance * 2.6 * hard + Math.sin(this.time * 2.3) * 0.5 * hard + against * 6.5 - this.wobble * 1.6) * h;
    this.balance += this.wobble * h;
    return Math.abs(this.balance) > 1;
  }

  // ---------------------------------------------------------------- in the air

  private takeOff(cp: number): void {
    const flat = this.speed * cp;
    this.vx = Math.sin(this.yaw) * flat;
    this.vz = Math.cos(this.yaw) * flat;
    this.vy = this.speed * this.rise * cp;
    this.mode = "air";
    this.airTime = 0;
    this.shifty = 0;
    this.grabTime = 0;
    this.vert = null;
    this.manual = false;
    this.spin.reset();
  }

  /** Direction straight down the slope. */
  private wayBack(rise: number, tilt: number): { nx: number; nz: number } {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const g = Math.hypot(rise, tilt) || 1;
    return { nx: -(fx * rise + fz * tilt) / g, nz: -(fz * rise - fx * tilt) / g };
  }

  /** A second ramp right behind the lip: pushing forward flies across instead of coming back. */
  private dropsBehind(back: { nx: number; nz: number }): boolean {
    return this.acrossSpine(back) > 0;
  }

  /** Metres from here to just below the lip of the second ramp, 0 when there is a deck or nothing behind the first. */
  private acrossSpine({ nx, nz }: { nx: number; nz: number }): number {
    const at = (way: number): number => this.world.height(this.x - nx * way, this.z - nz * way);
    let top = -Infinity;
    let crest = 0;
    for (let way = 0; way < 3.4; way += 0.04) {
      const y = at(way);
      if (y > top + 0.01) {
        top = y;
        crest = way;
      } else if (y < top - 0.3) return at(way + 0.9) < top - 0.8 ? way + 0.12 : 0;
      else if (way - crest > 0.9) return 0;
    }
    return 0;
  }

  /** Straight up out of a steep ramp and back into it. */
  private goVert({ nx, nz }: { nx: number; nz: number }): void {
    const along = this.vx * -nz + this.vz * nx;
    this.vy = Math.sqrt(Math.max(0, this.speed * this.speed - along * along));
    this.vx = -nz * along + nx * 0.14;
    this.vz = nx * along + nz * 0.14;
    this.x += nx * 0.12;
    this.z += nz * 0.12;
    this.y += 0.06;
    this.vert = { nx, nz, time: Math.max(0.3, (2 * this.vy) / SKATE_G) };
  }

  /** Spine: up out of one ramp and down into the one behind it, however high the jump is. */
  private goOver({ nx, nz }: { nx: number; nz: number }, extra: number): void {
    const way = this.acrossSpine({ nx, nz });
    const ground = this.world.height(this.x - nx * way, this.z - nz * way);
    const along = this.vx * -nz + this.vz * nx;
    this.vy = Math.sqrt(Math.max(4, this.speed * this.speed - along * along)) + extra;
    this.y += 0.06;
    const time = (this.vy + Math.sqrt(Math.max(0, this.vy * this.vy + 2 * SKATE_G * (this.y - ground)))) / SKATE_G;
    this.vx = -nz * along - nx * (way / time);
    this.vz = nx * along - nz * (way / time);
    this.vert = { nx: -nx, nz: -nz, time, over: true };
  }

  private fly(h: number, input: SkateInput): void {
    this.airTime += h;
    this.vy -= SKATE_G * h;
    const nx = this.x + this.vx * h;
    const nz = this.z + this.vz * h;
    const ground = this.world.height(nx, nz);
    const next = this.y + this.vy * h;
    if (ground - next > 0.3 + Math.hypot(this.vx, this.vz) * h * 4 || this.world.blocked(nx, nz)) {
      // Into the side of something
      if (Math.hypot(this.vx, this.vz) > 4.5) {
        this.bail("Dagegen geflogen");
        return;
      }
      this.vx *= -0.2;
      this.vz *= -0.2;
    } else {
      this.x = nx;
      this.z = nz;
    }
    this.y = next;
    if (Math.abs(input.steer) > 0.4 && this.airTime > 0.06) this.spin.press(-Math.sign(input.steer));
    else this.spin.release();
    this.spin.step(h);
    this.turn.step(h, this.flip ? 0 : input.turn ?? 0);
    if (Math.abs(this.turn.angle) > 0.9) this.shifty += h;
    if (this.flip) {
      const before = this.flip.at;
      this.flip.at += h / this.flip.trick.time;
      if (before < 1 && this.flip.at >= 1) {
        this.events.push({ type: "trick", name: this.flip.trick.name, points: this.flip.trick.points });
        this.flip = null;
      }
    }
    const grab = input.grab && !this.flip && this.airTime > 0.1;
    if (grab) this.grabTime += h;
    else if (this.grabbing && this.grabTime > 0.18) {
      this.events.push({ type: "trick", name: "Indy Grab", points: 100 + Math.round(this.grabTime * 28) * 10 });
      this.grabTime = 0;
    }
    this.grabbing = grab;
    if (this.cool === 0 && this.vy < 1.4 && (this.time > this.offRail || input.hold) && (!this.vert || input.hold || (input.push > 0.5 && !this.vert.over)) && !(this.flip && this.flip.at < 0.7) && this.catchLine(input)) return;
    if (this.y <= this.world.height(this.x, this.z)) this.touchDown();
  }

  private touchDown(): void {
    this.y = this.world.height(this.x, this.z);
    if (this.flip && this.flip.at < 1 - 0.28 * sportLevel.ease) return this.bail("Board noch in der Drehung");
    if (this.flip) this.events.push({ type: "trick", name: this.flip.trick.name, points: this.flip.trick.points });
    if (this.grabbing && this.airTime > 0.35 * sportLevel.ease ** 2) return this.bail("Hand noch am Board");
    const spin = judgeSpinLanding(this.spin.angle);
    if (spin.grade === "crash") return this.bail("Schräg gelandet");
    if (this.vert) this.yaw = Math.atan2(this.vx + this.vert.nx * 1.6, this.vz + this.vert.nz * 1.6);
    else if (Math.hypot(this.vx, this.vz) > 0.4) this.yaw = Math.atan2(this.vx, this.vz);
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    this.rise = this.slope(fx, fz);
    this.tilt = this.slope(fz, -fx);
    const cp = 1 / Math.hypot(1, this.rise);
    const flat = this.vx * fx + this.vz * fz;
    const hard = Math.abs(this.vy - flat * this.rise) * cp;
    if (hard > 11.5 * sportLevel.ease) return this.bail("Zu hart gelandet");
    if (this.shifty > 0.2) this.events.push({ type: "trick", name: "Shifty", points: 80 + Math.round(Math.min(1, this.shifty) * 9) * 10 });
    this.shifty = 0;
    // Still across: the wheels bite
    const across = Math.abs(this.turn.angle) > 1.1;
    if (spin.halfTurns > 0) this.events.push({ type: "trick", name: `${spin.halfTurns * 180}°`, points: 100 * spin.halfTurns * (1 + (spin.halfTurns - 1) * 0.25) });
    if (this.vert?.over) this.events.push({ type: "trick", name: "Spine Transfer", points: 200 + Math.round(this.airTime * 12) * 10 });
    else if (this.vert && this.airTime > 0.5) this.events.push({ type: "trick", name: "Air", points: Math.round(this.airTime * 12) * 10 });
    // Out of a ramp and back without a turn means tail first
    if (spin.flipped !== Boolean(this.vert && !this.vert.over)) this.fakie = !this.fakie;
    this.speed = (flat + this.vy * this.rise) * cp * (spin.grade === "shaky" || across ? 0.7 : 1);
    if (this.speed < 0) {
      this.speed = -this.speed;
      this.yaw += Math.PI;
      this.fakie = !this.fakie;
    }
    this.speed = Math.min(LIMIT, this.speed);
    this.mode = "ground";
    this.vert = null;
    this.flip = null;
    this.spin.reset();
    this.events.push({ type: "land", clean: spin.grade === "clean" && !across, hard });
  }

  // ---------------------------------------------------------------- on a rail

  private catchLine(input: SkateInput): boolean {
    const flat = Math.hypot(this.vx, this.vz);
    for (const line of this.world.lines) {
      const dx = line.bx - line.ax;
      const dz = line.bz - line.az;
      const span = Math.hypot(dx, dz);
      const at = clamp(((this.x - line.ax) * dx + (this.z - line.az) * dz) / (span * span), 0, 1);
      const px = line.ax + dx * at;
      const pz = line.az + dz * at;
      if (Math.hypot(px - this.x, pz - this.z) > 0.62) continue;
      const py = line.ay + (line.by - line.ay) * at;
      if (this.y - py > 0.36 || this.y - py < -0.34) continue;
      const along = (this.vx * dx + this.vz * dz) / span;
      const straight = Math.abs(along) < Math.max(1.1, flat * 0.42);
      // Above a ramp: forwards or the button holds the board on the coping, with the stick to a side it slides there
      const side = (Math.sin(this.yaw - Math.PI / 2) * dx + Math.cos(this.yaw - Math.PI / 2) * dz) * input.steer;
      const slides = Math.abs(input.steer) > 0.35;
      if (straight && this.vert && !slides) {
        this.stallOn(line, at, span, input);
        return true;
      }
      // Straight across nobody slides
      if (straight && !this.vert && !input.hold) continue;
      const dir = (straight && slides ? side : along) < 0 ? -1 : 1;
      // End of a short coping: catching here pops off on the next tick and the board hangs in the air.
      if ((at < 0.08 && dir < 0) || (at > 0.92 && dir > 0)) continue;
      const line3 = Math.atan2(dx * dir, dz * dir);
      const off = Math.sin(this.yaw + this.spin.angle + this.turn.angle - line3);
      const rest = Math.abs(off) > 0.62 ? Math.sign(off) * (Math.PI / 2) : 0;
      const from = (this.x - px) * Math.cos(line3) - (this.z - pz) * Math.sin(line3);
      const came = Math.abs(from) < 0.04 ? 0 : Math.sign(from);
      const name = grindName(rest, input.push, came * rest > 0, true);
      // Award in-air spin (e.g. mid-grind Ollie -> 180 -> re-grind!)
      const airSpin = judgeSpinLanding(this.spin.angle);
      if (airSpin.halfTurns > 0) {
        const half = airSpin.halfTurns;
        this.events.push({ type: "trick", name: `${half * 180}°`, points: 100 * half * (1 + (half - 1) * 0.25) });
        if (half % 2 === 1) this.fakie = !this.fakie;
      }
      this.grind = { line, dir, at: at * span, len: span, v: Math.max(this.vert ? 2.4 : 1.8, Math.abs(along)), name, rest, side: came };
      this.moves.start(name);
      this.turn.angle = rest;
      this.grindSpin.reset();
      this.grindSpin.angle = rest;
      this.flip = null;
      this.vert = null;
      this.grabbing = false;
      this.spin.reset();
      this.yaw = line3;
      this.mode = "grind";
      this.vx = this.vz = this.vy = 0;
      this.startBalance();
      this.events.push({ type: "grind", name });
      return true;
    }
    return false;
  }

  /** The board comes to rest on the coping: across it, on the tail after a half turn, or along it. */
  private stallOn(line: SkateLine, at: number, span: number, input: SkateInput): void {
    const { nx, nz } = this.vert!;
    const turned = Math.cos(this.spin.angle);
    const tail = turned < -0.55;
    const along = Math.abs(turned) <= 0.55;
    const name = this.grabbing ? "Indy Stall" : along ? "Axle Stall" : tail ? "Tail Stall" : input.hold ? "Blunt Stall" : "Rock to Fakie";
    const dx = line.bx - line.ax;
    const dz = line.bz - line.az;
    if (along) {
      const yaw = this.yaw + this.spin.angle;
      const way = Math.sin(yaw) * dx + Math.cos(yaw) * dz < 0 ? Math.PI : 0;
      this.yaw = Math.atan2(dx, dz) + way;
    } else this.yaw = Math.atan2(nx, nz) + (tail ? 0 : Math.PI);
    this.grind = { line, dir: 1, at: at * span, len: span, v: 0, name, rest: 0, side: 0, stall: { nx, nz, time: 0, tail: !tail && !along } };
    this.flip = null;
    this.vert = null;
    this.grabbing = false;
    this.spin.reset();
    this.turn.reset();
    this.mode = "grind";
    this.vx = this.vz = this.vy = 0;
    this.speed = 0;
    this.startBalance();
    this.events.push({ type: "grind", name });
  }

  private stand(h: number, input: SkateInput): void {
    const g = this.grind!;
    const s = g.stall!;
    const t = clamp(g.at / g.len, 0, 1);
    this.x = g.line.ax + (g.line.bx - g.line.ax) * t;
    this.y = g.line.ay + (g.line.by - g.line.ay) * t;
    this.z = g.line.az + (g.line.bz - g.line.az) * t;
    this.rise = this.tilt = 0;
    s.time += h;
    if (this.lose(h * 0.5, input.steer)) return this.bail("Vom Coping gekippt");
    if (s.time < 0.3 || (s.time < STALL && (input.hold || input.push > 0.3))) return;
    // Back into the ramp
    this.x += s.nx * 0.16;
    this.z += s.nz * 0.16;
    this.y = this.world.height(this.x, this.z);
    this.yaw = Math.atan2(s.nx, s.nz);
    if (s.tail) this.fakie = !this.fakie;
    this.speed = 1.2;
    this.mode = "ground";
    this.grind = null;
    this.cool = 0.4;
    this.events.push({ type: "steady" });
  }

  /** Jumping off the coping: straight up and back into the ramp. */
  private offCoping({ nx, nz }: { nx: number; nz: number }): void {
    this.x += nx * 0.14;
    this.z += nz * 0.14;
    this.vx = nx * 0.2;
    this.vz = nz * 0.2;
    // Way of travel as when coming up the ramp, so that landing works as after every air
    const facing = Math.cos(this.yaw - Math.atan2(nx, nz));
    this.yaw = Math.atan2(-nx, -nz);
    if (facing > 0.5) this.fakie = !this.fakie;
    this.vert = { nx, nz, time: Math.max(0.3, (2 * this.vy) / SKATE_G) };
  }

  private slide(h: number, input: SkateInput): void {
    const g = this.grind!;
    if (g.stall) return this.stand(h, input);
    // Left stick first balances; grind rotation (left stick) only when it is not correcting a tip.
    const balancing = Math.abs(this.balance) > 0.04 && Math.abs(input.steer) > 0.04 && Math.sign(input.steer) !== Math.sign(this.balance);
    const stick = balancing ? (input.turn ?? 0) : grindStick(input.steer, input.turn ?? 0);
    if (Math.abs(stick) > 0.25) g.rest = 0;
    this.grindSpin.step(h, stick);
    this.turn.angle = this.grindSpin.angle;
    let name = grindName(this.turn.angle, input.push, g.side * this.turn.angle > 0, true);
    if (this.grindSpin.take360()) {
      this.events.push({ type: "grind", name: "360 Slide", change: "new" });
    }
    const change = this.moves.step(h, name);
    if (change) {
      g.name = change.name;
      this.events.push({ type: "grind", name: change.name, change: change.fresh ? "new" : "again" });
    }
    const { line } = g;
    const fall = ((line.by - line.ay) * g.dir) / g.len;
    g.v += (-SKATE_G * fall - 0.35) * h;
    g.at += g.v * g.dir * h;
    const t = clamp(g.at / g.len, 0, 1);
    this.x = line.ax + (line.bx - line.ax) * t;
    this.y = line.ay + (line.by - line.ay) * t;
    this.z = line.az + (line.bz - line.az) * t;
    this.speed = g.v;
    this.rise = fall;
    if (g.at < 0 || g.at > g.len) {
      if (!this.nextLine(g)) this.leaveGrind(0.5);
      return;
    }
    if (g.v < 0.7) return this.leaveGrind(0.8);
    if (this.lose(h, input.steer)) this.bail("Vom Rail gekippt");
  }

  /** Bent rails and rows of edges are many short lines. */
  private nextLine(g: Grind): boolean {
    for (const line of this.world.lines) {
      if (line === g.line) continue;
      for (const dir of [1, -1] as const) {
        const [sx, sy, sz] = dir === 1 ? [line.ax, line.ay, line.az] : [line.bx, line.by, line.bz];
        if (Math.hypot(sx - this.x, sz - this.z) > 0.6 || Math.abs(sy - this.y) > 0.35) continue;
        const dx = (line.bx - line.ax) * dir;
        const dz = (line.bz - line.az) * dir;
        const len = Math.hypot(dx, dz);
        if ((dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / len < 0.7) continue;
        this.yaw = Math.atan2(dx, dz);
        g.line = line;
        g.dir = dir;
        g.len = len;
        g.at = dir === 1 ? 0 : len;
        return true;
      }
    }
    return false;
  }

  private leaveGrind(up: number): void {
    const g = this.grind!;
    this.vx = Math.sin(this.yaw) * g.v;
    this.vz = Math.cos(this.yaw) * g.v;
    this.vy = up + Math.max(-1.5, this.rise * g.v);
    this.y += 0.04;
    this.mode = "air";
    this.airTime = 0;
    this.shifty = 0;
    this.grabTime = 0;
    this.spin.reset();
    this.grind = null;
    this.cool = 0.3;
    this.offRail = this.time + 0.55;
    this.events.push({ type: "steady" });
  }

  // ---------------------------------------------------------------- falling

  bail(why: string): void {
    if (this.mode === "crash") return;
    if (this.mode === "ground") {
      this.vx = Math.sin(this.yaw) * this.speed * 0.5;
      this.vz = Math.cos(this.yaw) * this.speed * 0.5;
      this.vy = 1.5;
    } else if (this.mode === "grind") {
      this.vx = Math.sin(this.yaw) * this.grind!.v * 0.6 + Math.cos(this.yaw) * Math.sign(this.balance) * -1.6;
      this.vz = Math.cos(this.yaw) * this.grind!.v * 0.6 - Math.sin(this.yaw) * Math.sign(this.balance) * -1.6;
      this.vy = 1;
    } else {
      this.vx *= 0.45;
      this.vz *= 0.45;
      this.vy = Math.max(0, -this.vy * 0.15);
    }
    this.mode = "crash";
    this.crashTime = 0;
    this.grind = null;
    this.vert = null;
    this.flip = null;
    this.grabbing = false;
    this.manual = false;
    this.spin.reset();
    this.events.push({ type: "bail", why });
  }

  private tumble(h: number): void {
    this.crashTime += h;
    this.vy -= SKATE_G * h;
    const nx = this.x + this.vx * h;
    const nz = this.z + this.vz * h;
    if (this.world.blocked(nx, nz) || this.world.height(nx, nz) - this.y > 0.4) {
      this.vx *= -0.3;
      this.vz *= -0.3;
    } else {
      this.x = nx;
      this.z = nz;
    }
    this.y += this.vy * h;
    const ground = this.world.height(this.x, this.z);
    if (this.y <= ground) {
      this.y = ground;
      this.vy = Math.max(0, -this.vy * 0.25);
      const drag = Math.exp(-3.4 * h);
      this.vx *= drag;
      this.vz *= drag;
    }
    if (this.crashTime < CRASH_SECONDS) return;
    // Back on the board where they lie, or on the last flat spot when that is steep
    const steep = Math.hypot(this.slope(1, 0), this.slope(0, 1)) > 0.3;
    this.place(steep ? this.safe.x : this.x, steep ? this.safe.z : this.z, steep ? this.safe.yaw : this.yaw);
    this.events.push({ type: "steady" });
  }

  private rnd(): number {
    this.dice = (Math.imul(this.dice, 1664525) + 1013904223) >>> 0;
    return this.dice / 4294967296;
  }
}
