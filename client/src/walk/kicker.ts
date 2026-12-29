/** Table football: one ball, six rods, two sides. Side 0 stands at +z and shoots towards +x. */
export const FIELD = { x: 0.54, z: 0.29 } as const;
export const KICK_R = 0.018;
export const RODS: readonly { x: number; men: number; side: 0 | 1 }[] = [-0.46, -0.276, -0.092, 0.092, 0.276, 0.46].map((x, i) => ({ x, men: i === 0 || i === 5 ? 1 : 3, side: (i % 2) as 0 | 1 }));
export const MAN_STEP = 0.17;
export const SLIDE = 0.105;
export const GOAL = 0.095;
export const KICKER_WIN = 5;
const MAN = 0.024;
const KICK_TIME = 0.16;

export interface Side { slide: number; want: number; /** Seconds since the kick. */ kick: number }
export type KickEvent = "wall" | "kick" | "goal0" | "goal1" | "man";

export class Kicker {
  x = 0;
  z = 0;
  vx = 0;
  vz = 0;
  readonly sides: [Side, Side] = [{ slide: 0, want: 0, kick: 9 }, { slide: 0, want: 0, kick: 9 }];
  score: [number, number] = [0, 0];
  winner: 0 | 1 | null = null;
  readonly events: KickEvent[] = [];
  /** Until the ball is thrown in. */
  wait = 1.2;
  private lazy = 0;
  private readonly bots = [{ at: 0, off: 0, hold: 0 }, { at: 0, off: 0, hold: 0 }];

  constructor(private readonly rand: () => number = Math.random) {}

  restart(): void {
    this.score = [0, 0];
    this.winner = null;
    this.throwIn(1.2);
  }
  private throwIn(wait: number): void {
    Object.assign(this, { x: 0, z: (this.rand() < 0.5 ? -1 : 1) * 0.24, vx: 0, vz: 0, wait, lazy: 0 });
  }

  /** Middle of a man across the table. */
  man(rod: number, k: number): number {
    const { men, side } = RODS[rod]!;
    return (k - (men - 1) / 2) * MAN_STEP + this.sides[side].slide;
  }
  slide(side: 0 | 1, to: number): void {
    this.sides[side].want = Math.max(-SLIDE, Math.min(SLIDE, to));
  }
  kick(side: 0 | 1): void {
    if (this.sides[side].kick > 0.28) this.sides[side].kick = 0;
  }

  step(dt: number): void {
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 240) this.move(1 / 240);
  }

  private move(dt: number): void {
    for (const side of this.sides) {
      side.kick += dt;
      side.slide += Math.max(-1.1 * dt, Math.min(1.1 * dt, side.want - side.slide));
    }
    if (this.winner !== null) return;
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.vz = -Math.sign(this.z) * (0.5 + this.rand() * 0.2);
        this.vx = (this.rand() - 0.5) * 0.5;
      }
      return;
    }
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    const drag = Math.exp(-dt * 0.32);
    this.vx *= drag;
    this.vz *= drag;
    if (Math.abs(this.z) > FIELD.z - KICK_R) {
      this.z = Math.sign(this.z) * (FIELD.z - KICK_R);
      if (Math.abs(this.vz) > 0.15) this.events.push("wall");
      this.vz *= -0.8;
    }
    if (Math.abs(this.x) > FIELD.x - KICK_R) {
      if (Math.abs(this.z) < GOAL) {
        if (Math.abs(this.x) > FIELD.x + 0.01) this.goal(this.x > 0 ? 0 : 1);
      } else {
        this.x = Math.sign(this.x) * (FIELD.x - KICK_R);
        if (Math.abs(this.vx) > 0.15) this.events.push("wall");
        this.vx *= -0.75;
      }
    }
    RODS.forEach((rod, r) => {
      const side = this.sides[rod.side];
      const to = rod.side === 0 ? 1 : -1;
      const swing = side.kick < KICK_TIME;
      const reach = MAN + KICK_R;
      const dx = this.x - rod.x;
      if (Math.abs(dx) > 0.07) return;
      for (let k = 0; k < rod.men; k += 1) {
        const dz = this.z - this.man(r, k);
        // A kick reaches a little farther, before and behind the man
        if (swing && Math.abs(dx) < 0.062 && Math.abs(dz) < reach) {
          const v = 1.75 + this.rand() * 0.35;
          const lean = Math.max(-0.62, Math.min(0.62, (dz / reach) * 0.75));
          this.vx = to * v * Math.cos(lean);
          this.vz = v * Math.sin(lean);
          this.x = rod.x + to * 0.04;
          side.kick = KICK_TIME;
          this.events.push("kick");
          return;
        }
        const d = Math.hypot(dx, dz);
        if (d >= reach || d === 0 || swing) continue;
        const [nx, nz] = [dx / d, dz / d];
        this.x = rod.x + nx * reach;
        this.z = this.man(r, k) + nz * reach;
        const into = this.vx * nx + this.vz * nz;
        if (into < 0) {
          this.vx -= nx * into * 1.45;
          this.vz -= nz * into * 1.45;
          if (into < -0.2) this.events.push("man");
        }
        return;
      }
    });
    // A man at the edge never pushes the ball through the board
    this.z = Math.max(KICK_R - FIELD.z, Math.min(FIELD.z - KICK_R, this.z));
    const v = Math.hypot(this.vx, this.vz);
    if (v > 2.4) {
      this.vx *= 2.4 / v;
      this.vz *= 2.4 / v;
    }
    // Nobody reaches it: a push towards the middle
    this.lazy = v < 0.09 ? this.lazy + dt : 0;
    if (this.lazy > 1.4) {
      this.lazy = 0;
      this.vx = (this.rand() - 0.5) * 0.7;
      this.vz = -Math.sign(this.z || 1) * 0.35;
    }
  }

  private goal(side: 0 | 1): void {
    this.score[side] += 1;
    this.events.push(side === 0 ? "goal0" : "goal1");
    if (this.score[side] >= KICKER_WIN) this.winner = side;
    this.throwIn(1.5);
  }

  /** The neighbour on the other side: follows the ball a little late. */
  play(side: 0 | 1, dt: number, skill: number): void {
    const bot = this.bots[side]!;
    bot.at -= dt;
    bot.hold -= dt;
    if (bot.at <= 0) {
      bot.at = 0.09 + 0.16 * (1 - skill);
      bot.off = (this.rand() - 0.5) * (0.055 - 0.035 * skill);
      // The rod in the way of the ball
      const to = side === 0 ? 1 : -1;
      const mine = RODS.map((rod, r) => ({ rod, r })).filter(({ rod }) => rod.side === side);
      const guard = mine.filter(({ rod }) => (this.x - rod.x) * to > -0.03).sort((a, b) => Math.abs(this.x - a.rod.x) - Math.abs(this.x - b.rod.x))[0] ?? mine[0]!;
      const ahead = this.z + this.vz * Math.min(0.3, Math.abs(this.x - guard.rod.x) / Math.max(0.3, Math.abs(this.vx)));
      let best = 0;
      let near = Infinity;
      for (let k = 0; k < guard.rod.men; k += 1) {
        const want = ahead - (k - (guard.rod.men - 1) / 2) * MAN_STEP;
        const d = Math.abs(want - this.sides[side].slide) + (Math.abs(want) > SLIDE ? 1 : 0);
        if (d < near) { near = d; best = want; }
      }
      this.slide(side, best + bot.off);
    }
    if (bot.hold <= 0 && RODS.some((rod, r) => rod.side === side && Math.abs(this.x - rod.x) < 0.05 && Array.from({ length: rod.men }, (_, k) => k).some((k) => Math.abs(this.z - this.man(r, k)) < 0.035))) {
      this.kick(side);
      bot.hold = 0.5 + this.rand() * (1 - skill) * 0.8;
    }
  }

  pack(): number[] {
    const n = (v: number): number => Math.round(v * 1e4) / 1e4;
    return [n(this.x), n(this.z), n(this.vx), n(this.vz), n(this.sides[0].slide), n(Math.min(9, this.sides[0].kick)), this.score[0], this.score[1], this.winner ?? -1, n(Math.max(0, this.wait))];
  }
  /** On the side of the guest: what the host says, softly. */
  unpack(d: readonly number[]): boolean {
    if (d.length !== 10) return false;
    const [x, z, vx, vz, slide, kick, a, b, winner, wait] = d as [number, number, number, number, number, number, number, number, number, number];
    const far = Math.hypot(x - this.x, z - this.z) > 0.12;
    this.x = far ? x : this.x + (x - this.x) * 0.5;
    this.z = far ? z : this.z + (z - this.z) * 0.5;
    Object.assign(this, { vx, vz, wait, winner: winner === 0 ? 0 : winner === 1 ? 1 : null });
    this.sides[0].want = slide;
    if (kick < 0.2 && this.sides[0].kick > 0.25) this.sides[0].kick = kick;
    if (a > this.score[0]) this.events.push("goal0");
    if (b > this.score[1]) this.events.push("goal1");
    this.score = [a, b];
    return true;
  }
}
