/** Pool in the living room: rolling balls, the rules in short and a neighbour who plays along. Everything in metres, the table lies along x. */
export const TABLE = { x: 1.19, z: 0.59 } as const;
export const POOL_R = 0.03;
export const POOL_TOP = 0.812;
const POCKETS: readonly (readonly [number, number])[] = [[-1.18, -0.58], [0, -0.605], [1.18, -0.58], [-1.18, 0.58], [0, 0.605], [1.18, 0.58]];
const HOLE = 0.075;
const DRAG = 0.42;
const HEAD = -0.62;
const FOOT = 0.55;

export interface PoolBall { x: number; z: number; vx: number; vz: number; in: boolean }
/** 0 = still open, 1 = the plain ones (1–7), 2 = the striped ones (9–15). */
export type PoolGroup = 0 | 1 | 2;
export const groupOf = (n: number): PoolGroup => (n === 0 || n === 8 ? 0 : n < 8 ? 1 : 2);

export class Pool {
  readonly balls: PoolBall[] = [];
  turn: 0 | 1 = 0;
  /** What the first player has to pot; the other one has the rest. */
  group: PoolGroup = 0;
  winner: 0 | 1 | null = null;
  /** Shots so far. */
  shots = 0;
  moving = false;
  /** Since the last look: speed of the hits, and pots. */
  readonly knocks: number[] = [];
  private first = 0;
  private potted: number[] = [];

  constructor() {
    this.rack();
  }

  rack(): void {
    this.balls.length = 0;
    const put = (x: number, z: number): PoolBall => ({ x, z, vx: 0, vz: 0, in: false });
    const spots: [number, number][] = [];
    for (let r = 0; r < 5; r += 1) for (let k = 0; k <= r; k += 1) spots.push([FOOT + r * POOL_R * 1.76, (k - r / 2) * POOL_R * 2.04]);
    // Black in the middle, a plain and a striped one in the corners
    const order = [1, 9, 2, 10, 8, 3, 4, 11, 5, 12, 6, 13, 14, 7, 15];
    this.balls[0] = put(HEAD, 0);
    order.forEach((n, i) => (this.balls[n] = put(...spots[i]!)));
    Object.assign(this, { turn: 0, group: 0, winner: null, shots: 0, moving: false });
  }

  groupFor(player: 0 | 1): PoolGroup {
    return this.group === 0 ? 0 : player === 0 ? this.group : this.group === 1 ? 2 : 1;
  }
  left(group: PoolGroup): number {
    return this.balls.filter((ball, n) => !ball.in && groupOf(n) === group && n !== 0 && n !== 8).length;
  }
  /** What the player may hit first. */
  targets(player: 0 | 1): number[] {
    const own = this.groupFor(player);
    const list = this.balls.flatMap((ball, n) => (n === 0 || ball.in || n === 8 || (own !== 0 && groupOf(n) !== own) ? [] : [n]));
    return list.length ? list : [8];
  }

  /** `power` 0–1. */
  shoot(angle: number, power: number): void {
    const cue = this.balls[0]!;
    const v = 0.35 + 4.6 * Math.max(0, Math.min(1, power)) ** 1.35;
    cue.vx = Math.cos(angle) * v;
    cue.vz = Math.sin(angle) * v;
    this.moving = true;
    this.first = 0;
    this.potted = [];
    this.shots += 1;
    this.knocks.push(v);
  }

  step(dt: number): void {
    if (!this.moving) return;
    for (let left = Math.min(dt, 0.1); left > 1e-6 && this.moving; left -= 1 / 300) this.move(1 / 300);
  }
  /** To the end of the shot at once. */
  settle(): void {
    for (let i = 0; i < 300 * 40 && this.moving; i += 1) this.move(1 / 300);
  }

  private move(dt: number): void {
    const { balls } = this;
    let busy = false;
    for (const [n, ball] of balls.entries()) {
      if (ball.in) continue;
      const v = Math.hypot(ball.vx, ball.vz);
      if (v < 0.012) {
        ball.vx = ball.vz = 0;
        continue;
      }
      busy = true;
      const slow = Math.max(0, v - DRAG * dt) / v;
      ball.vx *= slow;
      ball.vz *= slow;
      ball.x += ball.vx * dt;
      ball.z += ball.vz * dt;
      if (POCKETS.some(([x, z]) => Math.hypot(ball.x - x, ball.z - z) < HOLE)) {
        ball.in = true;
        ball.vx = ball.vz = 0;
        this.potted.push(n);
        this.knocks.push(-1);
        continue;
      }
      // Beside a pocket the cushion opens
      const mouth = Math.abs(ball.x) < 0.075 || Math.abs(ball.x) > 1.12;
      if (Math.abs(ball.z) > TABLE.z - POOL_R && ball.z * ball.vz > 0 && !(mouth && Math.abs(ball.z) < TABLE.z)) {
        ball.z = Math.sign(ball.z) * (TABLE.z - POOL_R);
        ball.vz *= -0.78;
        ball.vx *= 0.96;
      }
      if (Math.abs(ball.x) > TABLE.x - POOL_R && ball.x * ball.vx > 0 && !(Math.abs(ball.z) > 0.52 && Math.abs(ball.x) < TABLE.x)) {
        ball.x = Math.sign(ball.x) * (TABLE.x - POOL_R);
        ball.vx *= -0.78;
        ball.vz *= 0.96;
      }
    }
    for (let a = 0; a < balls.length; a += 1) for (let b = a + 1; b < balls.length; b += 1) {
      const [p, q] = [balls[a]!, balls[b]!];
      if (p.in || q.in) continue;
      const [dx, dz] = [q.x - p.x, q.z - p.z];
      const d = Math.hypot(dx, dz);
      if (d >= POOL_R * 2 || d === 0) continue;
      const [nx, nz] = [dx / d, dz / d];
      const apart = (POOL_R * 2 - d) / 2;
      p.x -= nx * apart; p.z -= nz * apart;
      q.x += nx * apart; q.z += nz * apart;
      const into = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz;
      if (into <= 0) continue;
      if (a === 0 && this.first === 0) this.first = b;
      const push = into * 0.97;
      p.vx -= push * nx; p.vz -= push * nz;
      q.vx += push * nx; q.vz += push * nz;
      if (into > 0.05) this.knocks.push(into);
      busy = true;
    }
    if (!busy) this.judge();
  }

  /** What the last shot means, in a few words. */
  word = "";
  private judge(): void {
    this.moving = false;
    const { balls, potted, turn } = this;
    const other = turn === 0 ? 1 : 0;
    const own = this.groupFor(turn);
    const scratch = potted.includes(0);
    // Everything of the own kind was gone before this shot
    const ready = own !== 0 && this.left(own) + potted.filter((n) => groupOf(n) === own).length === 0;
    const wrong = this.first === 0 || (own === 0 ? this.first === 8 : ready ? this.first !== 8 : groupOf(this.first) !== own);
    if (potted.includes(8)) {
      if (this.shots === 1) this.spot(8, FOOT);
      else {
        this.winner = ready && !scratch ? turn : other;
        this.word = this.winner === turn ? "Schwarz versenkt!" : "Schwarz zu früh gefallen";
        return;
      }
    }
    if (scratch) this.spot(0, HEAD);
    const kinds = potted.filter((n) => n !== 0 && n !== 8);
    const foul = scratch || wrong;
    if (this.group === 0 && kinds.length && !foul && this.shots > 1) {
      const got = groupOf(kinds[0]!);
      this.group = turn === 0 ? got : got === 1 ? 2 : 1;
    }
    const mine = this.groupFor(turn);
    const again = !foul && kinds.some((n) => mine === 0 || groupOf(n) === mine);
    this.word = scratch ? "Weiße versenkt" : this.first === 0 ? "Nichts getroffen" : wrong ? "Falsche Kugel zuerst" : again ? "Versenkt, noch mal!" : "";
    if (!again) this.turn = other;
    void balls;
  }

  private spot(n: number, x: number): void {
    const ball = this.balls[n]!;
    Object.assign(ball, { z: 0, vx: 0, vz: 0, in: false });
    for (let i = 0; i < 40; i += 1) {
      ball.x = x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.02;
      if (this.balls.every((other) => other === ball || other.in || Math.hypot(other.x - ball.x, other.z) > POOL_R * 2)) return;
    }
  }

  /** Where the white one first meets something. */
  aim(angle: number): { x: number; z: number; hit: number; to: { x: number; z: number } | null } {
    const cue = this.balls[0]!;
    const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
    let far = Math.min(dx ? (Math.sign(dx) * (TABLE.x - POOL_R) - cue.x) / dx : Infinity, dz ? (Math.sign(dz) * (TABLE.z - POOL_R) - cue.z) / dz : Infinity);
    let hit = 0;
    this.balls.forEach((ball, n) => {
      if (n === 0 || ball.in) return;
      const [bx, bz] = [ball.x - cue.x, ball.z - cue.z];
      const along = bx * dx + bz * dz;
      const off2 = bx * bx + bz * bz - along * along;
      if (along <= 0 || off2 >= (POOL_R * 2) ** 2) return;
      const d = along - Math.sqrt((POOL_R * 2) ** 2 - off2);
      if (d < far) { far = d; hit = n; }
    });
    const at = { x: cue.x + dx * far, z: cue.z + dz * far };
    const ball = this.balls[hit]!;
    return { ...at, hit, to: hit ? { x: (ball.x - at.x) / (POOL_R * 2), z: (ball.z - at.z) / (POOL_R * 2) } : null };
  }

  /** The neighbour thinks: a ball that can go into a pocket, not too thin. `skill` 0–1. */
  think(skill: number, rand: () => number = Math.random): { angle: number; power: number } {
    const cue = this.balls[0]!;
    let best: { angle: number; power: number } | null = null;
    let worth = -Infinity;
    const clear = (ax: number, az: number, bx: number, bz: number, not: number): boolean => {
      const [dx, dz] = [bx - ax, bz - az];
      const long = Math.hypot(dx, dz) || 1e-6;
      return this.balls.every((ball, n) => {
        if (ball.in || n === 0 || n === not) return true;
        const along = ((ball.x - ax) * dx + (ball.z - az) * dz) / long;
        if (along < 0 || along > long) return true;
        return Math.abs((ball.x - ax) * dz - (ball.z - az) * dx) / long > POOL_R * 1.95;
      });
    };
    const targets = this.targets(this.turn);
    for (const n of targets) {
      const ball = this.balls[n]!;
      for (const [px, pz] of POCKETS) {
        const [tx, tz] = [px * 0.985 - ball.x, pz * 0.97 - ball.z];
        const way = Math.hypot(tx, tz);
        const [gx, gz] = [ball.x - (tx / way) * POOL_R * 2, ball.z - (tz / way) * POOL_R * 2];
        const [cx, cz] = [gx - cue.x, gz - cue.z];
        const run = Math.hypot(cx, cz);
        const cut = (cx * tx + cz * tz) / (run * way);
        if (cut < 0.3 || !clear(ball.x, ball.z, px, pz, n) || !clear(cue.x, cue.z, gx, gz, n)) continue;
        const value = cut * 2 - way * 0.6 - run * 0.35 - (Math.abs(px) < 0.1 ? 0.25 : 0);
        if (value <= worth) continue;
        worth = value;
        best = { angle: Math.atan2(cz, cx), power: Math.min(0.85, 0.24 + (way / cut + run) * 0.17) };
      }
    }
    if (!best) {
      const near = targets.map((n) => this.balls[n]!).sort((a, b) => Math.hypot(a.x - cue.x, a.z - cue.z) - Math.hypot(b.x - cue.x, b.z - cue.z))[0]!;
      best = { angle: Math.atan2(near.z - cue.z, near.x - cue.x), power: 0.45 };
    }
    if (this.shots === 0) return { angle: (rand() - 0.5) * 0.02, power: 0.95 };
    return { angle: best.angle + (rand() + rand() - 1) * (0.05 - 0.044 * skill), power: best.power };
  }

  /** As numbers for the friend at the table. */
  pack(): number[] {
    return [this.turn, this.group, this.winner ?? -1, this.shots, ...this.balls.flatMap((ball) => [ball.in ? 9 : Math.round(ball.x * 1e4) / 1e4, Math.round(ball.z * 1e4) / 1e4])];
  }
  unpack(d: readonly number[]): boolean {
    if (d.length !== 36) return false;
    this.turn = d[0] === 1 ? 1 : 0;
    this.group = d[1] === 1 ? 1 : d[1] === 2 ? 2 : 0;
    this.winner = d[2] === 0 ? 0 : d[2] === 1 ? 1 : null;
    this.shots = d[3]!;
    this.moving = false;
    this.balls.forEach((ball, n) => {
      const [x, z] = [d[4 + n * 2]!, d[5 + n * 2]!];
      Object.assign(ball, { x: Math.max(-TABLE.x, Math.min(TABLE.x, x)), z: Math.max(-TABLE.z, Math.min(TABLE.z, z)), vx: 0, vz: 0, in: x === 9 });
    });
    return true;
  }
}
