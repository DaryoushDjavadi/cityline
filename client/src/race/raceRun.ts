/** One ride of a race: gates, clock, tricks and the recorded way. No three.js and no page here. */
import { GATE_REACH, GHOST_MAX, POINTS_SECONDS, TRICK_ROUNDS, type RaceMode } from "../../../shared/src/index.ts";

export interface RacePose { x: number; y: number; z: number; yaw: number }

/** Seconds between two marks of a ghost. */
const GHOST_STEP = 0.2;
const ROUND_SECONDS = 25;

export class GhostRecorder {
  readonly data: number[] = [];
  private last = [0, 0, 0, 0];

  add(seconds: number, p: RacePose): void {
    while ((this.data.length / 4) * GHOST_STEP <= seconds && this.data.length < GHOST_MAX) {
      const now = [p.x * 10, p.y * 10, p.z * 10, p.yaw * 50].map(Math.round);
      // The short way round, so that a ghost never spins by a full turn
      while (now[3]! - this.last[3]! > 157) now[3]! -= 314;
      while (now[3]! - this.last[3]! < -157) now[3]! += 314;
      this.data.push(...now.map((v, i) => v - this.last[i]!));
      this.last = now;
    }
  }
}

export class GhostRide {
  private readonly at: Float32Array;
  readonly seconds: number;

  constructor(data: readonly number[]) {
    this.at = new Float32Array(data.length);
    const sum = [0, 0, 0, 0];
    data.forEach((v, i) => { this.at[i] = sum[i % 4]! += v; });
    this.seconds = Math.max(0, data.length / 4 - 1) * GHOST_STEP;
  }

  pose(seconds: number, out: RacePose): RacePose {
    const count = this.at.length / 4;
    const at = Math.max(0, Math.min(count - 1, seconds / GHOST_STEP));
    const i = Math.min(Math.floor(at), Math.max(0, count - 2));
    const v = (k: number): number => {
      const a = this.at[i * 4 + k] ?? 0;
      return a + ((this.at[i * 4 + 4 + k] ?? a) - a) * (count > 1 ? at - i : 0);
    };
    out.x = v(0) / 10;
    out.y = v(1) / 10;
    out.z = v(2) / 10;
    out.yaw = v(3) / 50;
    return out;
  }

  /** When the ghost passes the gates, in seconds. */
  splits(points: readonly number[]): number[] {
    const out: number[] = [];
    const from: RacePose = { x: 0, y: 0, z: 0, yaw: 0 };
    const to: RacePose = { x: 0, y: 0, z: 0, yaw: 0 };
    let gate = 1;
    for (let t = GHOST_STEP; t <= this.seconds + 1e-6 && gate * 2 < points.length; t += GHOST_STEP) {
      this.pose(t - GHOST_STEP, from);
      this.pose(t, to);
      while (gate * 2 < points.length && throughGate(points, gate, from.x, from.z, to.x, to.z)) {
        out[gate] = t;
        gate += 1;
      }
    }
    return out;
  }
}

/** Did the way from a to b go through this gate? Anywhere near its middle counts, from every side. */
export function throughGate(points: readonly number[], gate: number, ax: number, az: number, bx: number, bz: number): boolean {
  const x = points[gate * 2]!;
  const z = points[gate * 2 + 1]!;
  const dx = bx - ax;
  const dz = bz - az;
  const long = dx * dx + dz * dz;
  const k = long > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / long)) : 0;
  return Math.hypot(ax + dx * k - x, az + dz * k - z) < GATE_REACH;
}

/** Direction in which gate `i` is ridden through; 0 = +z. */
export function gateYaw(points: readonly number[], i: number): number {
  const last = points.length / 2 - 1;
  const a = Math.max(0, i - 1);
  const b = Math.min(last, i + 1);
  return Math.atan2(points[b * 2]! - points[a * 2]!, points[b * 2 + 1]! - points[a * 2 + 1]!);
}

export type RunNews = "gate" | "trick" | "miss" | "end";

export class RaceRun {
  /** Seconds since the start. */
  clock = 0;
  /** Next gate. */
  gate = 1;
  done = false;
  /** Tricks shown, or repeated, round by round; "" = missed. */
  readonly rounds: string[] = [];
  private roundAt = 0;
  private base = -1;
  private points_ = 0;
  private last: RacePose | null = null;
  readonly ghost = new GhostRecorder();

  /** `repeat`: tricks somebody has shown before, for the S.K.A.T.E. game. */
  constructor(readonly mode: RaceMode, readonly points: readonly number[], readonly repeat: readonly string[] | null = null) {}

  get gates(): number { return this.points.length / 2 - 1; }
  /** Rounds of the trick game. */
  get need(): number { return this.repeat ? this.repeat.length : TRICK_ROUNDS; }
  get made(): number { return this.rounds.filter(Boolean).length; }
  get wanted(): string { return this.repeat?.[this.rounds.length] ?? ""; }
  get left(): number { return Math.max(0, (this.mode === "tricks" ? this.roundAt + ROUND_SECONDS : POINTS_SECONDS) - this.clock); }
  get score(): number { return this.mode === "race" ? Math.round(this.clock * 1000) : this.mode === "points" ? this.points_ : this.made; }

  step(dt: number, pose: RacePose, sportPoints: number): RunNews | null {
    if (this.done) return null;
    this.clock += dt;
    this.ghost.add(this.clock, pose);
    const was = this.last ?? pose;
    this.last = { ...pose };
    if (this.mode === "race") {
      if (!throughGate(this.points, this.gate, was.x, was.z, pose.x, pose.z)) return null;
      this.gate += 1;
      this.done = this.gate > this.gates;
      return this.done ? "end" : "gate";
    }
    if (this.mode === "points") {
      if (this.base < 0) this.base = sportPoints;
      this.points_ = Math.max(0, Math.round(sportPoints - this.base));
      this.done = this.left <= 0;
      return this.done ? "end" : null;
    }
    return this.left <= 0 ? this.round("") : null;
  }

  /** Tricks of a clean landing, by their name in the trick list. */
  landed(names: readonly string[]): RunNews | null {
    if (this.done || this.mode !== "tricks") return null;
    if (this.repeat) return names.includes(this.wanted) ? this.round(this.wanted) : null;
    const fresh = names.find((name) => !this.rounds.includes(name));
    return fresh ? this.round(fresh) : null;
  }

  fell(): RunNews | null {
    return this.done || this.mode !== "tricks" ? null : this.round("");
  }

  private round(name: string): RunNews {
    this.rounds.push(name);
    this.roundAt = this.clock;
    this.done = this.rounds.length >= this.need;
    return this.done ? "end" : name ? "trick" : "miss";
  }
}
