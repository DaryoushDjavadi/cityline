/**
 * Parkour on foot: jumping, flips and screws, climbing, running along walls, from roof to roof.
 * Pure movement without drawing, so that the tests can run it. Heights are world units, `y` is where the feet are.
 */

export interface ParkourWorld {
  /** Bare ground, roads and ramps. */
  ground(x: number, z: number): number;
  /** Top of the building or thing drawn there, -Infinity where nothing stands. */
  top(x: number, z: number): number;
  /** This very point is solid for somebody on the ground (walls, trunks, water). */
  blocked(x: number, z: number): boolean;
  water(x: number, z: number): boolean;
  /** Nobody gets through here at any height (walls of a room). */
  wall?(x: number, z: number): boolean;
  /** Highest place for the feet: below a ceiling. */
  ceiling?(x: number, z: number): number;
  /** What the feet take without a jump, otherwise half a metre. */
  step?: number;
  /** Slower or faster than in the street, 1 = the same. */
  pace?: number;
}

export interface ParkourInput {
  /** Where the player wants to go, world directions, length 0..1. */
  x: number;
  z: number;
  run: boolean;
  /** Jump is held: higher as long as it lasts. */
  hold: boolean;
}

export type ParkourMode = "ground" | "air" | "climb" | "hang" | "mantle" | "wall" | "roll" | "crash";
export type ParkourTrick = "front" | "back" | "left" | "right";
export type ParkourEvent = { kind: "jump" | "land" | "roll" | "crash" | "splash" | "beat" | "top" } | { kind: "trick"; name: string; points: number };

/** This high nobody has to lift more than a foot. */
const STEP = 0.5;
/** Run over anything up to this height without slowing down. */
const VAULT = 1.4;
const GRAVITY = 15;
const RADIUS = 0.36;
const WALK = 6;
const RUN = 11.4;
const CLIMB = 2.4;
/** Feet hang this far below the edge the hands hold. */
const HANG = 1.85;
/** From the edge up onto the feet. */
export const MANTLE_TIME = 0.85;
/** A flip or a screw takes this long. */
export const TURN_TIME = 0.6;
const FULL = Math.PI * 2;
/** From here a landing is a roll, from there it hurts. */
const ROLL_FROM = 3.2;
const HURT_FROM = 13;
const AROUND = Array.from({ length: 8 }, (_, i) => [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)] as const);

export class Parkour {
  mode: ParkourMode = "ground";
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  /** Turned so far, + forwards. */
  flip = 0;
  /** Turned about the long axis, + to the left. */
  spin = 0;
  /** Seconds in the present mode. */
  time = 0;
  /** Way into the wall while climbing, along it while running on it. */
  face = { x: 0, z: 1 };
  /** Which side the wall is on while running along it: -1 left, 1 right. */
  side = 0;
  /** The last fall was a long one: shown slowly. */
  hard = false;
  events: ParkourEvent[] = [];
  combo: string[] = [];
  points = 0;

  private flipLeft = 0;
  private spinLeft = 0;
  private peak = 0;
  private push = 0;
  private wallTime = 0;
  private wallRest = 0;
  private beat = 9;
  private boost = 0;
  private quiet = 0;
  /** Way of pulling up: from where to where. */
  private pull = { x: 0, y: 0, z: 0, toX: 0, toY: 0, toZ: 0 };
  private asked = 9;
  private lift = 0;
  private from: { x: number; y: number; z: number; roof: boolean } = { x: 0, y: 0, z: 0, roof: false };
  private safe = { x: 0, z: 0 };

  constructor(private readonly world: ParkourWorld) {}

  place(x: number, z: number): void {
    this.x = x;
    this.z = z;
    this.y = this.world.ground(x, z);
    this.safe = { x, z };
    this.vx = this.vy = this.vz = 0;
    this.flip = this.spin = this.flipLeft = this.spinLeft = 0;
    this.combo = [];
    this.points = 0;
    this.events = [];
    this.set("ground");
  }

  /** Higher than the street: on a wall, a car port or a roof. */
  get high(): boolean {
    return this.y - this.world.ground(this.x, this.z) > 0.6;
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vz);
  }

  /** Still turning in the air. */
  get turning(): boolean {
    return this.flipLeft !== 0 || this.spinLeft !== 0;
  }

  /** Something was built where the feet are. */
  get stuck(): boolean {
    return this.mode === "ground" && this.floor(this.x, this.z, this.y) === null;
  }

  /** A quick pull up the wall right now. */
  get quick(): boolean {
    return this.boost > 0;
  }

  /** Is there something at this height, for the camera. */
  solid(x: number, z: number, y: number): boolean {
    return this.world.top(x, z) > y - 0.2;
  }

  private set(mode: ParkourMode): void {
    this.mode = mode;
    this.time = 0;
  }

  /** Can the feet stand or pass here at this height, and on what? null = a wall. */
  private floor(x: number, z: number, y: number): number | null {
    if (this.world.wall?.(x, z)) return null;
    const ground = this.world.ground(x, z);
    const top = this.world.top(x, z);
    const step = this.world.step ?? STEP;
    if (top > ground && top <= y + step) return top;
    if (ground > y + STEP + 0.3) return null;
    const near = y - ground;
    if (top > ground) return near < 2.2 && !this.world.blocked(x, z) ? ground : null;
    // Trunks, lamp posts and closed grounds have no top to stand on
    if (near < 2.6 && this.world.blocked(x, z) && !(this.world.water(x, z) && (near > 0.25 || this.mode === "air"))) return null;
    return ground;
  }

  /** With shoulders: the highest thing under the feet, null at a wall. */
  private stand(x: number, z: number, y: number): number | null {
    const middle = this.floor(x, z, y);
    if (middle === null) return null;
    let best = middle;
    for (const [dx, dz] of AROUND) {
      const f = this.floor(x + dx * RADIUS, z + dz * RADIUS, y);
      if (f === null) return null;
      // Toes over the edge still hold, but a kerb beside the feet does not lift them
      if (f <= y + 0.05 && f > best) best = f;
    }
    return best;
  }

  /** One step sideways, sliding along whatever is in the way. True when it stopped the way. */
  private move(dx: number, dz: number): boolean {
    const parts = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2));
    let hit = false;
    for (let k = 0; k < parts; k += 1) {
      const [px, pz] = [dx / parts, dz / parts];
      let free = false;
      for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        const nx = this.x + (px * c - pz * s) * c;
        const nz = this.z + (px * s + pz * c) * c;
        if (this.stand(nx, nz, this.y) === null) continue;
        this.x = nx;
        this.z = nz;
        free = turn === 0;
        break;
      }
      if (!free) hit = true;
    }
    return hit;
  }

  /** Height of the wall right ahead, 0 when there is none that can be climbed. */
  private wallAhead(dx: number, dz: number): number {
    let best = 0;
    for (const d of [0.5, 0.75]) {
      const top = this.world.top(this.x + dx * d, this.z + dz * d);
      if (top > this.y + 0.05) best = Math.max(best, top - this.y);
    }
    return best;
  }

  /** Way out of the wall nearby, null in the open. */
  private away(): { x: number; z: number } | null {
    let [x, z] = [0, 0];
    for (const [dx, dz] of AROUND) {
      if (this.floor(this.x + dx * 0.6, this.z + dz * 0.6, this.y) !== null) continue;
      x -= dx;
      z -= dz;
    }
    const l = Math.hypot(x, z);
    return l < 0.1 ? null : { x: x / l, z: z / l };
  }

  /** The button or a flick upwards. power 0..1. */
  jump(power = 0.5): boolean {
    this.asked = 0;
    if (this.mode === "ground" || (this.mode === "roll" && this.time > 0.25)) {
      this.leave(6.1 + power * 2.6);
      this.events.push({ kind: "jump" });
      return true;
    }
    if (this.mode === "hang") return this.pullUp();
    if (this.mode === "climb") {
      // In time with the hands: every pull at the right moment takes a big piece of the wall
      const good = this.beat > 0.34 && this.beat < 0.85;
      this.beat = 0;
      if (good) {
        this.boost = 0.3;
        this.events.push({ kind: "beat" });
      }
      return good;
    }
    if (this.mode === "wall" || (this.mode === "air" && this.time > 0.08)) {
      const out = this.away();
      if (!out) return false;
      const along = this.mode === "wall" ? 0.8 : 0;
      this.vx = this.vx * along + out.x * 6;
      this.vz = this.vz * along + out.z * 6;
      const head = this.mode === "air";
      this.leave(7);
      this.wallRest = 0.25;
      this.events.push({ kind: "jump" });
      if (head) {
        this.score("Wall Flip", 400);
        this.flipLeft -= FULL;
      } else this.score("Absprung von der Wand", 150);
      return true;
    }
    return false;
  }

  /** Lets go of the wall and pushes off backwards. */
  letGo(): void {
    if (this.mode !== "climb" && this.mode !== "hang") return;
    this.vx = -this.face.x * 4;
    this.vz = -this.face.z * 4;
    this.leave(5);
    this.wallRest = 0.5;
  }

  trick(which: ParkourTrick): boolean {
    if (this.mode !== "air") return false;
    const flips = which === "front" || which === "back";
    const left = flips ? this.flipLeft : this.spinLeft;
    const way = which === "front" || which === "left" ? 1 : -1;
    // One more on top while the last one is nearly round, never against it
    if (left !== 0 && (Math.sign(left) !== way || Math.abs(left) > FULL * 0.75)) return false;
    if (flips) this.flipLeft += way * FULL;
    else this.spinLeft += way * FULL;
    const both = this.flipLeft !== 0 && this.spinLeft !== 0;
    this.score(both ? (this.flipLeft > 0 ? "Schraube vorwärts" : "Schraube rückwärts") : which === "front" ? "Salto vorwärts" : which === "back" ? "Salto rückwärts" : "360", both ? 450 : flips ? 300 : 200);
    return true;
  }

  private score(name: string, points: number): void {
    this.combo.push(name);
    this.points += points;
    this.quiet = 0;
    this.events.push({ kind: "trick", name, points });
  }

  private leave(up: number): void {
    const ground = this.world.ground(this.x, this.z);
    if (this.mode === "ground" || this.mode === "roll") this.from = { x: this.x, y: this.y, z: this.z, roof: this.y - ground > 2 };
    // Below a ceiling only as high as there is room
    const room = this.world.ceiling ? Math.max(0, this.world.ceiling(this.x, this.z) - this.y) : Infinity;
    const most = Math.sqrt(2 * GRAVITY * room);
    this.vy = Math.min(up, most);
    this.peak = this.y;
    this.lift = up > most ? 0 : 0.22;
    this.set("air");
  }

  step(dt: number, input: ParkourInput): void {
    const n = Math.max(1, Math.ceil(dt / 0.02));
    for (let i = 0; i < n; i += 1) this.sub(dt / n, input);
  }

  private sub(dt: number, input: ParkourInput): void {
    this.time += dt;
    this.asked += dt;
    this.beat += dt;
    this.wallRest = Math.max(0, this.wallRest - dt);
    if (this.mode === "ground") this.walk(dt, input);
    else if (this.mode === "air") this.fly(dt, input);
    else if (this.mode === "climb") this.climb(dt, input);
    else if (this.mode === "hang") this.hang(dt, input);
    else if (this.mode === "mantle") this.mantle();
    else if (this.mode === "wall") this.along(dt, input);
    else this.tumble(dt, input);
  }

  private walk(dt: number, input: ParkourInput): void {
    const want = (input.run ? RUN : WALK) * (this.world.pace ?? 1);
    const pull = 1 - Math.exp(-dt * 16);
    this.vx += (input.x * want - this.vx) * pull;
    this.vz += (input.z * want - this.vz) * pull;
    const wish = Math.hypot(input.x, input.z);
    this.quiet += dt;
    if (this.quiet > 1.5) {
      this.combo.length = 0;
      this.points = 0;
    }
    const [ox, oz] = [this.x, this.z];
    let stopped = false;
    if (this.speed > 0.02) stopped = this.move(this.vx * dt, this.vz * dt);
    if (stopped && wish > 0.5) {
      const [dx, dz] = [input.x / wish, input.z / wish];
      const wall = this.wallAhead(dx, dz);
      if (wall > 0 && input.run && wall <= VAULT) {
        this.leave(Math.sqrt(2 * GRAVITY * (wall + 0.3)));
        this.lift = 0;
        [this.vx, this.vz] = [dx * RUN * 0.9, dz * RUN * 0.9];
        this.score("Überspringen", 50);
        return;
      }
      const slid = Math.hypot(this.x - ox, this.z - oz) / Math.max(1e-6, this.speed * dt);
      this.push = wall > 0 && slid < 0.5 ? this.push + dt * (input.run ? 4 : 1) : 0;
      // Whoever only walks up to a door does not climb the house
      if (this.push > (wall < VAULT ? 0.2 : 0.4)) return this.grab(dx, dz);
    } else this.push = 0;
    const under = this.stand(this.x, this.z, this.y) ?? this.y;
    if (this.y - under > 0.6) {
      this.leave(0);
      this.lift = 0;
      return;
    }
    this.y = under;
    if (!this.world.blocked(this.x, this.z)) this.safe = { x: this.x, z: this.z };
  }

  private grab(dx: number, dz: number): void {
    this.face = { x: dx, z: dz };
    this.push = 0;
    this.boost = 0;
    this.beat = 9;
    this.vx = this.vy = this.vz = 0;
    this.flip = this.spin = this.flipLeft = this.spinLeft = 0;
    this.set("climb");
  }

  private climb(dt: number, input: ParkourInput): void {
    const { face } = this;
    const into = input.x * face.x + input.z * face.z;
    this.boost = Math.max(0, this.boost - dt);
    this.quiet = 0;
    const speed = this.boost > 0 ? 8.5 : into > 0.35 ? CLIMB : into < -0.35 ? -3.4 : 0;
    const wall = this.wallAhead(face.x, face.z);
    // With swing straight over the edge, otherwise the hands find it first
    if (speed > 0 && wall > VAULT * 0.7 && wall <= HANG && !(this.boost > 0 && this.pullUp())) return this.set("hang");
    if (this.mode !== "climb") return;
    if (speed > 0 && wall > 0.05 && wall < HANG && this.pullUp()) return;
    if (wall <= 0.05) {
      // Over the edge
      for (const d of [0.8, 0.6, 1]) {
        const [nx, nz] = [this.x + face.x * d, this.z + face.z * d];
        const f = this.stand(nx, nz, this.y + 0.35);
        if (f === null || f < this.y - 1) continue;
        this.x = nx;
        this.z = nz;
        this.y = f;
        this.set("ground");
        this.from = { x: nx, y: f, z: nz, roof: false };
        if (f - this.world.ground(nx, nz) > 2) this.events.push({ kind: "top" });
        return;
      }
      // Nothing to stand on up there: drops over the ridge
      this.vx = face.x * 3;
      this.vz = face.z * 3;
      return this.leave(4);
    }
    this.shimmy(dt, input);
    this.y += Math.min(speed * dt, wall);
    const ground = this.stand(this.x, this.z, this.y);
    if (ground !== null && speed < 0 && this.y <= ground + 0.02) {
      this.y = ground;
      this.set("ground");
    }
  }

  /** Hands walk sideways along the wall as well. */
  private shimmy(dt: number, input: ParkourInput): void {
    const { face } = this;
    const across = input.x * face.z - input.z * face.x;
    if (Math.abs(across) <= 0.35) return;
    const sx = face.z * across * 1.6 * dt;
    const sz = -face.x * across * 1.6 * dt;
    if (this.stand(this.x + sx, this.z + sz, this.y) !== null && this.world.top(this.x + sx + face.x * 0.7, this.z + sz + face.z * 0.7) > this.y + 0.9) {
      this.x += sx;
      this.z += sz;
    }
  }

  /** Holds on to the edge with both hands. */
  private hang(dt: number, input: ParkourInput): void {
    const { face } = this;
    this.quiet = 0;
    const wall = this.wallAhead(face.x, face.z);
    if (wall < 0.6 || wall > HANG + 1) return this.set("climb");
    // The hands find the edge, the body settles below it
    this.y += (wall - HANG) * (1 - Math.exp(-dt * 14));
    const into = input.x * face.x + input.z * face.z;
    if (into < -0.6 && this.time > 0.25) return this.drop();
    if (into > 0.5 && this.time > 0.32 && this.pullUp()) return;
    this.shimmy(dt, input);
  }

  private drop(): void {
    this.vx = -this.face.x;
    this.vz = -this.face.z;
    this.leave(0);
    this.wallRest = 0.5;
  }

  /** Up over the edge, false when there is no room to stand up there. */
  private pullUp(): boolean {
    const { face } = this;
    const top = this.y + this.wallAhead(face.x, face.z);
    for (const d of [0.8, 0.6, 1]) {
      const [nx, nz] = [this.x + face.x * d, this.z + face.z * d];
      const f = this.stand(nx, nz, top + 0.1);
      if (f === null || f < top - 1) continue;
      this.pull = { x: this.x, y: this.y, z: this.z, toX: nx, toY: f, toZ: nz };
      this.vx = this.vy = this.vz = 0;
      this.flip = this.spin = this.flipLeft = this.spinLeft = 0;
      this.set("mantle");
      return true;
    }
    return false;
  }

  private mantle(): void {
    const { pull } = this;
    const t = Math.min(1, this.time / MANTLE_TIME);
    const ease = (a: number, b: number): number => {
      const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
      return k * k * (3 - 2 * k);
    };
    // First up along the wall, then over the edge
    const up = ease(0, 0.42) * 0.52 + ease(0.36, 0.86) * 0.48;
    const on = ease(0.45, 0.95);
    this.x = pull.x + (pull.toX - pull.x) * on;
    this.y = pull.y + (pull.toY - pull.y) * up;
    this.z = pull.z + (pull.toZ - pull.z) * on;
    this.quiet = 0;
    if (t < 1) return;
    this.from = { x: this.x, y: this.y, z: this.z, roof: false };
    this.set("ground");
    if (this.y - this.world.ground(this.x, this.z) > 2) this.events.push({ kind: "top" });
  }

  private along(dt: number, input: ParkourInput): void {
    this.vy -= GRAVITY * 0.28 * dt;
    this.y += this.vy * dt;
    this.underCeiling();
    this.peak = Math.max(this.peak, this.y);
    this.wallTime += dt;
    const out = this.away();
    if (!out || this.wallTime > 1 || input.x * out.x + input.z * out.z > 0.6) {
      this.wallRest = 0.35;
      this.set("air");
      return;
    }
    // Pressed gently against the wall
    this.move((this.vx - out.x) * dt, (this.vz - out.z) * dt);
    this.touch(dt);
  }

  private underCeiling(): void {
    const most = this.world.ceiling?.(this.x, this.z) ?? Infinity;
    if (this.y <= most) return;
    this.y = most;
    this.vy = Math.min(0, this.vy);
  }

  private fly(dt: number, input: ParkourInput): void {
    this.lift = input.hold ? Math.max(0, this.lift - dt) : 0;
    this.vy -= GRAVITY * (this.lift > 0 ? 0.35 : 1) * dt;
    this.y += this.vy * dt;
    this.underCeiling();
    this.peak = Math.max(this.peak, this.y);
    const steer = 9 * dt;
    const most = Math.max(this.speed, WALK);
    this.vx += input.x * steer;
    this.vz += input.z * steer;
    if (this.speed > most) {
      const k = most / this.speed;
      this.vx *= k;
      this.vz *= k;
    }
    const turn = (FULL / TURN_TIME) * dt;
    const part = (left: number): number => Math.sign(left) * Math.min(Math.abs(left), turn);
    const f = part(this.flipLeft);
    const s = part(this.spinLeft);
    this.flip += f;
    this.spin += s;
    this.flipLeft -= f;
    this.spinLeft -= s;
    const hit = this.move(this.vx * dt, this.vz * dt);
    if (hit && this.wallRest === 0) {
      const out = this.away();
      const speed = this.speed;
      const into = out ? -(this.vx * out.x + this.vz * out.z) : 0;
      if (out && speed > 5 && into < speed * 0.8 && this.y - this.world.ground(this.x, this.z) > 0.4) {
        // Glancing: a few steps along the wall
        const [tx, tz] = [this.vx + out.x * into, this.vz + out.z * into];
        const l = Math.hypot(tx, tz) || 1;
        this.vx = (tx / l) * speed * 0.95;
        this.vz = (tz / l) * speed * 0.95;
        this.vy = Math.max(2.6, this.vy * 0.6);
        this.face = { x: tx / l, z: tz / l };
        this.side = out.x * (tz / l) - out.z * (tx / l) > 0 ? 1 : -1;
        this.wallTime = 0;
        this.flip = this.spin = this.flipLeft = this.spinLeft = 0;
        this.set("wall");
        this.score("Wandlauf", 150);
        return;
      }
      const wish = Math.hypot(input.x, input.z);
      if (wish > 0.5) {
        const [dx, dz] = [input.x / wish, input.z / wish];
        const wall = this.wallAhead(dx, dz);
        if (this.vy < 3.5 && !this.turning && wall > STEP) {
          if (wall > HANG + 0.45 && this.vy >= 2) return this.touch(dt);
          this.grab(dx, dz);
          if (wall < 1 && this.pullUp()) return;
          if (wall <= HANG + 0.45) this.set("hang");
          return;
        }
      }
    }
    this.touch(dt);
  }

  /** Is there something under the feet now? */
  private touch(dt: number): void {
    const under = this.stand(this.x, this.z, this.y - Math.min(0, this.vy * dt));
    if (under === null || this.vy > 0 || this.y > under) return;
    this.y = under;
    this.land();
  }

  private land(): void {
    const drop = this.peak - this.y;
    const left = Math.max(Math.abs(this.flipLeft), Math.abs(this.spinLeft));
    if (this.world.water(this.x, this.z) && this.y <= this.world.ground(this.x, this.z) + 0.1 && this.world.blocked(this.x, this.z)) {
      this.events.push({ kind: "splash" });
      const { safe } = this;
      this.place(safe.x, safe.z);
      this.events.push({ kind: "splash" });
      return;
    }
    const roof = this.y - this.world.ground(this.x, this.z) > 2;
    if (roof && this.from.roof && Math.hypot(this.x - this.from.x, this.z - this.from.z) > 6) this.score("Von Dach zu Dach", 500);
    // Pressed just before touching down: rolls out of falls from high up
    const ready = this.asked < 0.4;
    this.flip = this.spin = 0;
    const missed = left > 1.7;
    this.flipLeft = this.spinLeft = 0;
    if (missed || drop > (ready ? HURT_FROM * 2 : HURT_FROM)) {
      this.hard = drop > HURT_FROM;
      this.combo.length = 0;
      this.points = 0;
      this.vx *= 0.5;
      this.vz *= 0.5;
      this.set("crash");
      this.events.push({ kind: "crash" });
      return;
    }
    this.vy = 0;
    this.quiet = 0;
    if (drop > ROLL_FROM) {
      if (drop > 6) this.score("Abrollen", 100);
      if (this.speed < 3) {
        this.vx = this.face.x * 3;
        this.vz = this.face.z * 3;
      }
      this.set("roll");
      this.events.push({ kind: "roll" });
      return;
    }
    this.set("ground");
    this.events.push({ kind: "land" });
  }

  private tumble(dt: number, input: ParkourInput): void {
    const crash = this.mode === "crash";
    const drag = Math.exp(-dt * (crash ? 2.6 : 0.5));
    this.vx *= drag;
    this.vz *= drag;
    this.move(this.vx * dt, this.vz * dt);
    const under = this.stand(this.x, this.z, this.y) ?? this.y;
    if (this.y - under > 0.6) {
      this.leave(0);
      this.lift = 0;
      return;
    }
    this.y = under;
    const length = crash ? (this.hard ? 1.7 : 0.85) : 0.5;
    if (this.time > length || (crash && !this.hard && this.time > 0.55 && Math.hypot(input.x, input.z) > 0.5)) this.set("ground");
  }
}
