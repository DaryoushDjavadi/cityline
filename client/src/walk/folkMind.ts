/** What the housemates do: the same for everybody in the home, from the clock alone. Finding the way around the furniture. */
import { homeBlocked, homeKind, ROOMS, type HomePiece } from "../../../shared/src/index.ts";
import { seatsOf, type Seat } from "./homeSeats.ts";

const Q = Math.PI / 2;
export interface Doing {
  what: "seat" | "cook" | "stand" | "water" | "dance" | "music" | "warm";
  x: number;
  z: number;
  yaw: number;
  seat?: Seat;
  piece?: HomePiece;
}
/** How long one thing takes. */
export const DOING_TIME = 38;

const rand = (seed: number): number => {
  let s = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  s ^= s >>> 13;
  s = Math.imul(s, 0xc2b2ae35);
  return ((s ^ (s >>> 16)) >>> 0) / 4294967296;
};
const FRONT: Partial<Record<string, Doing["what"]>> = { kueche: "cook", busch: "water", pflanze: "water", kaktus: "water", regal: "stand", aquarium: "stand", kamin: "warm", feuerschale: "warm", grill: "cook", plattenspieler: "music", klavier: "music", katze: "stand", fernseher: "stand" };

/** A free place in front of a piece. */
export function placeAt(piece: HomePiece, pieces: readonly HomePiece[]): { x: number; z: number; yaw: number } | null {
  const kind = homeKind(piece.k)!;
  for (const side of [0, 1, 3, 2]) {
    const turn = (piece.r + side) * Q;
    const out = (side % 2 ? kind.w : kind.d) / 2 + 0.42;
    const x = piece.x + Math.sin(turn) * out;
    const z = piece.z + Math.cos(turn) * out;
    if (!homeBlocked(x, z, pieces)) return { x, z, yaw: turn + Math.PI };
  }
  return null;
}

/** What number `who` of the housemates does in this stretch of time. `taken` = pieces of the others. */
export function doingAt(slot: number, who: number, pieces: readonly HomePiece[], taken: ReadonlySet<HomePiece>, party: boolean, night: boolean): Doing {
  const r = (n: number): number => rand(slot * 31 + who * 977 + n);
  if (party && r(1) < 0.75) {
    for (let i = 0; i < 12; i += 1) {
      const [x, z] = [-7.6 + r(10 + i) * 9, -2.8 + r(30 + i) * 5];
      if (!homeBlocked(x, z, pieces, 0.45)) return { what: "dance", x, z, yaw: r(5) * 6.28 };
    }
  }
  const list: { weight: number; make: () => Doing | null; piece: HomePiece }[] = [];
  for (const piece of pieces) {
    if (taken.has(piece)) continue;
    const seats = seatsOf(piece);
    if (seats.length && piece.k !== "whirlpool") {
      const bed = piece.k === "bett";
      list.push({ piece, weight: bed ? (night ? 9 : 0.2) : piece.k === "sofa" ? 3 : 1.2, make: () => {
        const seat = seats[Math.floor(r(3) * seats.length)]!;
        return { what: "seat", x: seat.x, z: seat.z, yaw: seat.yaw, seat, piece };
      } });
    }
    const what = FRONT[piece.k];
    if (what) list.push({ piece, weight: piece.k === "kueche" ? 3 : 1, make: () => {
      const at = placeAt(piece, pieces);
      return at && { what, ...at, piece };
    } });
  }
  let left = r(2) * list.reduce((sum, one) => sum + one.weight, 0);
  for (let i = 0; i < list.length; i += 1) {
    left -= list[i]!.weight;
    if (left > 0) continue;
    for (let k = 0; k < list.length; k += 1) {
      const doing = list[(i + k) % list.length]!.make();
      if (doing) return doing;
    }
  }
  return { what: "stand", x: 0.4 + who * 0.7, z: 6.4, yaw: Math.PI };
}

// ------------------------------------------------------------ the way

const STEP = 0.4;
const X0 = -15;
const Z0 = -25;
const W = Math.ceil(30 / STEP) + 1;
const H = Math.ceil(35 / STEP) + 1;

export class HomeWays {
  private free = new Uint8Array(0);
  private from = new Int32Array(W * H);

  /** After every change of the furniture. */
  learn(pieces: readonly HomePiece[]): void {
    this.free = new Uint8Array(W * H);
    for (let j = 0; j < H; j += 1) for (let i = 0; i < W; i += 1) this.free[j * W + i] = homeBlocked(X0 + i * STEP, Z0 + j * STEP, pieces, 0.24) ? 0 : 1;
  }
  private cell(x: number, z: number): number {
    const [ci, cj] = [Math.round((x - X0) / STEP), Math.round((z - Z0) / STEP)];
    for (let r = 0; r < 6; r += 1) {
      let best = -1;
      let near = Infinity;
      for (let j = Math.max(0, cj - r); j <= Math.min(H - 1, cj + r); j += 1) for (let i = Math.max(0, ci - r); i <= Math.min(W - 1, ci + r); i += 1) {
        if (!this.free[j * W + i]) continue;
        const [dx, dz] = [X0 + i * STEP - x, Z0 + j * STEP - z];
        // Not through the wall into the next room
        const d = Math.hypot(dx, dz) + (roomOf(X0 + i * STEP, Z0 + j * STEP) === roomOf(x, z) ? 0 : 3);
        if (d < near) { near = d; best = j * W + i; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  /** Points from here to there, the last one is the goal itself; null = shut in. */
  path(x: number, z: number, tx: number, tz: number): { x: number; z: number }[] | null {
    const [start, goal] = [this.cell(x, z), this.cell(tx, tz)];
    if (start < 0 || goal < 0) return null;
    const { from, free } = this;
    from.fill(-1);
    // From the goal, so that the way reads forwards
    const queue = [goal];
    from[goal] = goal;
    for (let q = 0; q < queue.length && from[start] < 0; q += 1) {
      const at = queue[q]!;
      const [i, j] = [at % W, Math.floor(at / W)];
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        const [a, b] = [i + di, j + dj];
        if (a < 0 || b < 0 || a >= W || b >= H) continue;
        const next = b * W + a;
        if (!free[next] || from[next] >= 0 || (di && dj && (!free[j * W + a] || !free[b * W + i]))) continue;
        from[next] = at;
        queue.push(next);
      }
    }
    if (from[start]! < 0) return null;
    const cells: { x: number; z: number }[] = [];
    for (let at = start; at !== goal; at = from[at]!) cells.push({ x: X0 + (at % W) * STEP, z: Z0 + Math.floor(at / W) * STEP });
    cells.push({ x: X0 + (goal % W) * STEP, z: Z0 + Math.floor(goal / W) * STEP });
    // Straight on where nothing is in the way
    const out: { x: number; z: number }[] = [];
    let here = { x, z };
    for (let i = 0; i < cells.length;) {
      let k = Math.min(cells.length - 1, i + 14);
      while (k > i && !this.open(here, cells[k]!)) k -= 1;
      here = cells[k]!;
      out.push(here);
      i = k + 1;
    }
    out.push({ x: tx, z: tz });
    return out;
  }
  private open(a: { x: number; z: number }, b: { x: number; z: number }): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.15);
    for (let i = 1; i <= n; i += 1) {
      const [x, z] = [a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n];
      if (!this.free[Math.round((z - Z0) / STEP) * W + Math.round((x - X0) / STEP)]) return false;
    }
    return true;
  }
}
const roomOf = (x: number, z: number): string => ROOMS.find((room) => x >= room.x0 && x <= room.x1 && z >= room.z0 && z <= room.z1)?.id ?? "";
