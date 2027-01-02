/**
 * Sea map: three islands around the own one, each with its own shape and its own people. Everything here is only for
 * this player and never touches the city. Pure rules, the pictures are in render/voyageScene.ts.
 */
export type IslandKind = "village" | "pirates" | "wild";

export interface Neighbour {
  id: number;
  kind: IslandKind;
  name: string;
  seed: number;
  /** Direction from the own island, 0 = north, clockwise, and how far away on the map (0..1). */
  angle: number;
  far: number;
}

export const ISLAND_INFO: Record<IslandKind, { title: string; text: string }> = {
  village: { title: "Händlerdorf", text: "Freundliche Leute mit einem Markt: jeden Tag vier Tauschangebote." },
  pirates: { title: "Piratenlager", text: "Vertreib die Bande mit Farbbeuteln und hol dir den Schatz." },
  wild: { title: "Wilde Insel", text: "Niemand wohnt hier. Tiere, dichter Wald und Muscheln am Strand." },
};

const NAMES: Record<IslandKind, readonly string[]> = {
  village: ["Möwenruh", "Laternenbucht", "Korbmacherei", "Salzhafen", "Apfelholm"],
  pirates: ["Krummsäbel", "Schattenkap", "Totenfels", "Rabennest", "Pulverklippe"],
  wild: ["Farnholm", "Hirschinsel", "Nebelwald", "Muschelsand", "Fuchsrücken"],
};

/** Small steady random numbers. */
export function dice(seed: number): () => number {
  let a = (seed | 0) ^ 0x5bd1e995;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The same city always has the same neighbours. */
export function neighbours(seed: number): Neighbour[] {
  const roll = dice(seed * 31 + 7);
  const turn = roll() * Math.PI * 2;
  const kinds: IslandKind[] = ["village", "pirates", "wild"];
  // Which way each of them lies
  for (let i = 2; i > 0; i -= 1) {
    const k = Math.floor(roll() * (i + 1));
    [kinds[i], kinds[k]] = [kinds[k]!, kinds[i]!];
  }
  return kinds.map((kind, id) => ({
    id, kind, name: NAMES[kind][Math.floor(roll() * NAMES[kind].length)]!, seed: Math.floor(roll() * 1e9),
    angle: (turn + ((id + roll() * 0.4) * Math.PI * 2) / 3) % (Math.PI * 2), far: 0.72 + roll() * 0.28,
  }));
}

/** Half the side of the ground that is modelled. */
export const ISLAND_REACH = 120;
export const SITE = { x: 0, z: -8, r: 24 } as const;
const smooth = (from: number, to: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export class IslandShape {
  private readonly waves: { n: number; a: number; p: number }[];
  private readonly hills: { x: number; z: number; r: number; h: number }[];

  constructor(readonly kind: IslandKind, seed: number) {
    const roll = dice(seed);
    this.waves = [2, 3, 5, 8].map((n) => ({ n, a: (0.13 / Math.sqrt(n)) * (0.6 + roll() * 0.8), p: roll() * Math.PI * 2 }));
    const count = kind === "wild" ? 5 : 4;
    this.hills = Array.from({ length: count }, (_, i) => {
      // Around the clearing in the middle, never on the way up from the landing in the south
      const a = -Math.PI / 2 + ((i + 0.5) / count - 0.5) * Math.PI * 1.45 + (roll() - 0.5) * 0.3;
      const d = 44 + roll() * 9;
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, r: 18 + roll() * 10, h: (kind === "pirates" ? 11 : 8) + roll() * 8 };
    });
  }

  /** Distance of the shore in this direction. */
  shore(angle: number): number {
    return 74 * (1 + this.waves.reduce((sum, w) => sum + w.a * Math.sin(angle * w.n + w.p), 0));
  }

  height(x: number, z: number): number {
    const d = Math.hypot(x, z);
    const inside = this.shore(Math.atan2(z, x)) - d;
    if (inside < 0) return Math.max(-7, inside * 0.16);
    let y = Math.min(1.1, inside * 0.13) + smooth(8, 26, inside) * 1.7;
    const flat = smooth(SITE.r - 4, SITE.r + 12, Math.hypot(x - SITE.x, z - SITE.z));
    for (const hill of this.hills) {
      const near = 1 - Math.hypot(x - hill.x, z - hill.z) / hill.r;
      if (near > 0) y += hill.h * near * near * (3 - 2 * near) * flat * smooth(2, 16, inside);
    }
    return y + (Math.sin(x * 0.21 + z * 0.13) * Math.cos(z * 0.17 - x * 0.05)) * 0.35 * flat * smooth(6, 20, inside);
  }

  /** First dry place from the sea towards the middle. */
  ashore(x: number, z: number): { x: number; z: number } {
    const d = Math.max(1, Math.hypot(x, z));
    for (let k = d; k > 10; k -= 0.5) if (this.height((x / d) * k, (z / d) * k) > 0.45) return { x: (x / d) * k, z: (z / d) * k };
    return { x: 0, z: 0 };
  }
}

/** Steering the boat: the sea has an end, the shore stops it. */
export class VoyageBoat {
  x = 0;
  z = 0;
  /** 0 = towards −z. */
  yaw = 0;
  speed = 0;
  turn = 0;

  constructor(private readonly shape: IslandShape) {
    this.z = shape.shore(Math.PI / 2) + 62;
  }

  /** Something solid under the hull? */
  private aground(x: number, z: number): boolean { return this.shape.height(x, z) > -0.75; }

  step(dt: number, steer: number, gas: number): void {
    this.turn += (steer - this.turn) * Math.min(1, dt * 4);
    const want = gas >= 0 ? gas * 15 : gas * 5;
    this.speed += (want - this.speed) * Math.min(1, dt * (Math.abs(want) < Math.abs(this.speed) ? 1.1 : 0.9));
    this.yaw -= this.turn * dt * (0.35 + Math.min(1, Math.abs(this.speed) / 8) * 0.75) * (this.speed < -0.3 ? -1 : 1);
    const [fx, fz] = [-Math.sin(this.yaw), -Math.cos(this.yaw)];
    const step = this.speed * dt;
    const nose = Math.sign(step) * 5.5;
    if (step !== 0 && this.aground(this.x + fx * (step + nose), this.z + fz * (step + nose))) {
      this.speed = 0;
      return;
    }
    this.x += fx * step;
    this.z += fz * step;
    const d = Math.hypot(this.x, this.z);
    if (d > 190) [this.x, this.z] = [(this.x / d) * 190, (this.z / d) * 190];
  }

  /** Close enough to get off: where the feet touch ground. */
  landing(): { x: number; z: number } | null {
    const at = this.shape.ashore(this.x, this.z);
    return Math.hypot(at.x - this.x, at.z - this.z) < 19 ? at : null;
  }
}

export const PIRATES = { count: 4, hits: 2, lives: 3, sees: 24, range: 15 } as const;

export interface Pirate {
  id: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  hits: number;
  state: "guard" | "chase" | "flee" | "gone";
  /** Where it stands on guard. */
  home: { x: number; z: number };
  wait: number;
  throwIn: number;
  hurt: number;
}

export interface PaintBall { x: number; y: number; z: number; vx: number; vy: number; vz: number; mine: boolean; age: number }
export interface CrewNews { splat?: { x: number; y: number; z: number; mine: boolean }; hitMe?: boolean; gaveUp?: number; won?: boolean; threw?: number }

const BALL_FALL = 9;

/** The gang at the treasure: harmless paint balls on both sides, whoever is hit often enough runs off. */
export class PirateCrew {
  readonly pirates: Pirate[];
  readonly balls: PaintBall[] = [];
  lives: number = PIRATES.lives;
  private readonly roll: () => number;

  constructor(private readonly shape: IslandShape, seed: number) {
    this.roll = dice(seed + 99);
    this.pirates = Array.from({ length: PIRATES.count }, (_, id) => {
      const a = (id / PIRATES.count) * Math.PI * 2 + 0.6;
      const home = { x: SITE.x + Math.cos(a) * 11, z: SITE.z + Math.sin(a) * 11 };
      return { id, ...home, yaw: a, speed: 0, hits: 0, state: "guard", home, wait: this.roll() * 3, throwIn: 1.5, hurt: 0 };
    });
  }

  get left(): number { return this.pirates.filter((p) => p.state === "guard" || p.state === "chase").length; }

  /** Woke up at the boat again: full of courage, and the gang has calmed down. */
  again(): void {
    this.lives = PIRATES.lives;
    this.balls.length = 0;
    for (const p of this.pirates) if (p.state === "chase") p.state = "guard";
  }

  /** From the hand in the direction of view; helps a little when somebody stands close to it. */
  throwAt(x: number, y: number, z: number, yaw: number, pitch: number): void {
    const speed = 27;
    let [dx, dy, dz] = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    let best = 0.975;
    for (const p of this.pirates) {
      if (p.state === "flee" || p.state === "gone") continue;
      const to = [p.x - x, this.shape.height(p.x, p.z) + 1.2 - y, p.z - z] as const;
      const far = Math.hypot(...to);
      if (far > 34) continue;
      const along = (to[0] * -Math.sin(yaw) + to[2] * -Math.cos(yaw)) / Math.max(0.1, Math.hypot(to[0], to[2]));
      if (along < best) continue;
      best = along;
      const time = far / speed;
      [dx, dy, dz] = [to[0] / far, (to[1] + 0.5 * BALL_FALL * time * time) / far, to[2] / far];
    }
    this.balls.push({ x, y, z, vx: dx * speed, vy: dy * speed, vz: dz * speed, mine: true, age: 0 });
  }

  step(dt: number, me: { x: number; y: number; z: number } | null, blocked: (x: number, z: number) => boolean): CrewNews[] {
    const news: CrewNews[] = [];
    for (const p of this.pirates) {
      if (p.state === "gone") continue;
      p.hurt = Math.max(0, p.hurt - dt);
      const away = me ? Math.hypot(me.x - p.x, me.z - p.z) : Infinity;
      if (p.state === "guard" && away < PIRATES.sees) p.state = "chase";
      else if (p.state === "chase" && away > PIRATES.sees * 1.9) p.state = "guard";
      let to = p.home;
      let speed = 1.6;
      if (p.state === "chase" && me) {
        // Each from another side, never all at one spot
        const a = Math.atan2(p.z - me.z, p.x - me.x) + Math.sin(p.id * 2.1) * 0.3;
        to = { x: me.x + Math.cos(a) * 7, z: me.z + Math.sin(a) * 7 };
        speed = p.hurt > 0 ? 0 : 3.1;
        p.throwIn -= dt;
        if (away < PIRATES.range && p.throwIn <= 0 && p.hurt <= 0) {
          p.throwIn = 2.4 + this.roll() * 1.8;
          const y = this.shape.height(p.x, p.z) + 1.5;
          const time = away / 13;
          const miss = (): number => (this.roll() - 0.5) * 1.5;
          this.balls.push({ x: p.x, y, z: p.z, vx: (me.x + miss() - p.x) / time, vy: (me.y + 1.1 - y) / time + 0.5 * BALL_FALL * time, vz: (me.z + miss() - p.z) / time, mine: false, age: 0 });
          news.push({ threw: p.id });
        }
      } else if (p.state === "flee") {
        const d = Math.max(1, Math.hypot(p.x, p.z));
        to = { x: (p.x / d) * 200, z: (p.z / d) * 200 };
        speed = 6.2;
        if (this.shape.height(p.x, p.z) < 0.5) {
          p.state = "gone";
          continue;
        }
      } else {
        p.wait -= dt;
        if (p.wait < 0) {
          p.wait = 3 + this.roll() * 4;
          const a = this.roll() * Math.PI * 2;
          p.home = { x: SITE.x + Math.cos(a) * 11, z: SITE.z + Math.sin(a) * 11 };
        }
      }
      const [dx, dz] = [to.x - p.x, to.z - p.z];
      const far = Math.hypot(dx, dz);
      p.speed = far > 0.6 ? speed : 0;
      if (p.speed > 0) {
        const step = Math.min(far, p.speed * dt);
        // Around things in the way
        for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
          const a = Math.atan2(dz, dx) + turn;
          const [nx, nz] = [p.x + Math.cos(a) * step, p.z + Math.sin(a) * step];
          if (p.state !== "flee" && blocked(nx, nz)) continue;
          [p.x, p.z] = [nx, nz];
          p.yaw = Math.atan2(Math.cos(a), Math.sin(a));
          break;
        }
      } else if (p.state === "chase" && me) p.yaw = Math.atan2(me.x - p.x, me.z - p.z);
    }
    for (let i = this.balls.length - 1; i >= 0; i -= 1) {
      const b = this.balls[i]!;
      // Small steps, so that a fast ball does not fly through anybody
      let done = false;
      for (let k = 0; k < 3 && !done; k += 1) {
        const h = dt / 3;
        b.vy -= BALL_FALL * h;
        b.x += b.vx * h;
        b.y += b.vy * h;
        b.z += b.vz * h;
        b.age += h;
        if (b.mine) {
          const hit = this.pirates.find((p) => (p.state === "guard" || p.state === "chase") && Math.hypot(p.x - b.x, p.z - b.z) < 0.85 && Math.abs(this.shape.height(p.x, p.z) + 1 - b.y) < 1.2);
          if (hit) {
            done = true;
            hit.hits += 1;
            hit.hurt = 0.7;
            hit.state = "chase";
            if (hit.hits >= PIRATES.hits) {
              hit.state = "flee";
              news.push({ gaveUp: hit.id, won: this.left === 0 });
            }
          }
        } else if (me && Math.hypot(me.x - b.x, me.z - b.z) < 0.6 && Math.abs(me.y + 1 - b.y) < 1.1) {
          done = true;
          this.lives -= 1;
          news.push({ hitMe: true });
        }
        if (!done && (b.y < this.shape.height(b.x, b.z) || b.y < 0 || b.age > 4)) done = true;
      }
      if (!done) continue;
      news.push({ splat: { x: b.x, y: b.y, z: b.z, mine: b.mine } });
      this.balls.splice(i, 1);
    }
    return news;
  }
}

/** What was already found, kept on this device only. One reward per island and day. */
export interface VoyageLog { seen: number[]; paid: Record<string, string> }

export function readLog(seed: number, storage: Pick<Storage, "getItem">): VoyageLog {
  try {
    const raw = JSON.parse(storage.getItem(`cityline.voyage.${seed}`) ?? "null") as Partial<VoyageLog> | null;
    return { seen: Array.isArray(raw?.seen) ? raw.seen.filter(Number.isInteger) : [], paid: raw?.paid && typeof raw.paid === "object" ? { ...raw.paid } : {} };
  } catch {
    return { seen: [], paid: {} };
  }
}

export function writeLog(seed: number, log: VoyageLog, storage: Pick<Storage, "setItem">): void {
  try {
    storage.setItem(`cityline.voyage.${seed}`, JSON.stringify(log));
  } catch {
    /* storage full or blocked: then it is only forgotten */
  }
}
