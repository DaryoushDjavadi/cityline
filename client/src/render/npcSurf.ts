/**
 * People surfing at one break: they wait outside, paddle for a wave, ride it, jump off the lip, fall and paddle back.
 * One of them can be pulled into the wave by a jetski. Only movement here, no drawing (waterPeople.ts).
 */
import { crestBend, sectionAt } from "../../../shared/src/index.ts";
import { crestScale, faceWidth, type SurfWaveInstance, type SurfWaveSim } from "./surfWaves.ts";

export type SurferState = "wait" | "paddle" | "ride" | "crash" | "back" | "towIn" | "towOut";

export interface NpcSurfer {
  state: SurferState;
  /** Place in the zone: along the coast and towards the beach. */
  along: number;
  depth: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vy: number;
  speed: number;
  lean: number;
  pitch: number;
  /** 0 = lying, 1 = standing. */
  stand: number;
  stroke: number;
  spin: number;
  air: boolean;
  airTime: number;
  timer: number;
  wave: SurfWaveInstance | null;
  /** Ride share of the planned jump and fall, >1 = none. */
  jumpAt: number;
  fallAt: number;
  phase: number;
  slot: number;
  towed: boolean;
  /** Metres farther along on the open wall when two share a wave. */
  gap: number;
  /** For the drawing: a splash is due. */
  splash: number;
}

export interface TowSki {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  lean: number;
  speed: number;
  leg: number;
}

const TAKEOFF = 0.19;
const ROPE = 9;
const GRAVITY = 9.8;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (dt: number, rate: number): number => 1 - Math.exp(-dt * rate);

/** Places on the wall stretch with the size of the wave. */
const wideOf = (w: SurfWaveInstance): number => Math.max(1, faceWidth(w.peakHeight * w.envelope) / 1.5);

export class SurfCrew {
  readonly surfers: NpcSurfer[] = [];
  readonly ski: TowSki | null;
  private readonly taken = new Set<SurfWaveInstance>();
  /** Waves that somebody already decided about, true = left to the player. */
  private readonly given = new Map<SurfWaveInstance, boolean>();
  private left = false;
  private dice: number;

  constructor(readonly sim: SurfWaveSim, count: number, tow: boolean) {
    this.dice = (Math.round(sim.spot.originX * 13 + sim.spot.originZ * 7) ^ 0x2545f491) >>> 0;
    for (let i = 0; i < count + (tow ? 1 : 0); i += 1) {
      const towed = tow && i === count;
      const s: NpcSurfer = { state: towed ? "towOut" : "wait", along: 0, depth: 0, x: 0, y: 0, z: 0, yaw: 0, vy: 0, speed: 0, lean: 0, pitch: 0, stand: towed ? 1 : 0, stroke: i, spin: 0, air: false, airTime: 0, timer: 0, wave: null, jumpAt: 9, fallAt: 9, phase: i * 1.9, slot: i, towed, gap: 0, splash: 0 };
      const home = this.home(s);
      s.along = home.along;
      s.depth = home.depth;
      this.surfers.push(s);
      this.place(s, 0);
      s.yaw = this.heading(0, 1);
    }
    if (!tow) this.ski = null;
    else {
      const s = this.surfers[count]!;
      const { x, z } = sim.localToWorld(s.along - 8 * sim.spot.peelDir, s.depth);
      this.ski = { x, z, y: s.y, yaw: s.yaw, pitch: 0, lean: 0, speed: 0, leg: 3 };
    }
  }

  private roll(): number {
    this.dice = (Math.imul(this.dice, 1664525) + 1013904223) >>> 0;
    return this.dice / 4294967296;
  }

  /** World heading of a direction given in the zone. */
  private heading(alongV: number, depthV: number): number {
    const { alongDirX, alongDirZ, shoreDirX, shoreDirZ } = this.sim.spot;
    return Math.atan2(alongDirX * alongV + shoreDirX * depthV, alongDirZ * alongV + shoreDirZ * depthV);
  }

  /** Progress where surfers catch waves (near the outer pier head when a pier stands here). */
  private takeoffP(): number {
    const span = this.sim.pierSpan;
    if (!span) return TAKEOFF;
    const halfD = this.sim.spot.zoneDepth * 0.5;
    const pHead = clamp((span.minDepth / halfD + 1.05) * 0.5, TAKEOFF, this.sim.runOut - 0.35);
    return clamp(pHead - 0.14, TAKEOFF, this.sim.runOut - 0.45);
  }

  /** Where they sit and wait: just outside of the place the wave starts to break. */
  private home(s: NpcSurfer): { along: number; depth: number } {
    const { zoneLength: l, zoneDepth: d, peelDir } = this.sim.spot;
    const span = this.sim.pierSpan;
    if (span && !s.towed) {
      const along = span.along - (20 + (s.slot % 3) * 4.5) * peelDir;
      return { along, depth: this.takeoffDepth(along) - 6 - (s.slot % 3) * 2.2 };
    }
    if (s.towed) return { along: -l * 0.3 * peelDir, depth: -d * 0.78 };
    const along = (-l * 0.34 + 2 + s.slot * 5) * peelDir;
    return { along, depth: this.takeoffDepth(along) - 6.5 - s.slot * 1.4 };
  }

  /** How far in the crest of a wave is when it can be caught here. */
  private takeoffDepth(along: number): number {
    return this.sim.spot.zoneDepth * (this.takeoffP() - 0.525) + crestBend(this.sim.spot, along);
  }

  step(dt: number, player: { x: number; z: number } | null): void {
    for (const wave of this.taken) if (!wave.active || wave.progress < -0.2) this.taken.delete(wave);
    for (const wave of this.given.keys()) if (!wave.active || wave.progress < -0.2) this.given.delete(wave);
    const guest = player ? this.sim.worldToLocal(player.x, player.z) : null;
    this.share(guest);
    for (const s of this.surfers) {
      s.splash = 0;
      this.move(s, dt, guest);
    }
    if (this.ski) this.drive(this.ski, this.surfers[this.surfers.length - 1]!, dt);
  }

  /**
   * Who takes the next wave: whoever has waited longest, and often a second one farther along on the open wall.
   * With the player in the line-up they take turns: one wave for the player alone, the next one for the others.
   */
  private share(guest: { along: number; depth: number } | null): void {
    const tp = this.takeoffP();
    const wave = this.sim.pierSpan ? this.freeWave(tp - 0.28, tp + 0.04) : this.freeWave(-0.16, 0.02);
    if (!wave || this.given.has(wave)) return;
    const { along } = this.home(this.surfers[0]!);
    const near = guest !== null && Math.abs(guest.along - along) < 40 && Math.abs(guest.depth - this.takeoffDepth(along)) < 30;
    this.left = near && !this.left;
    if (this.left) {
      this.given.set(wave, true);
      return;
    }
    const ready = this.surfers.filter((s) => s.state === "wait" && s.timer > (this.sim.pierSpan ? 0.6 : 1.5)).sort((a, b) => b.timer - a.timer);
    // Nobody ready yet: look again as long as the wave can still be caught
    if (ready.length === 0) return;
    this.given.set(wave, false);
    this.taken.add(wave);
    const pair = ready.slice(0, this.roll() < (this.sim.pierSpan ? 0.85 : 0.6) ? 2 : 1).sort((a, b) => a.slot - b.slot);
    pair.forEach((s, i) => {
      s.wave = wave;
      s.gap = i * (this.sim.pierSpan ? 6.5 : 11);
      s.state = "paddle";
      s.timer = 0;
    });
  }

  private freeWave(from: number, to: number): SurfWaveInstance | null {
    for (const w of this.sim.waves) if (w.active && w.progress > from && w.progress < to && !this.taken.has(w)) return w;
    return null;
  }

  private takeOff(s: NpcSurfer): void {
    s.state = "ride";
    s.timer = 0;
    s.jumpAt = this.roll() < 0.6 ? 0.22 + this.roll() * 0.5 : 9;
    // Beside a pier the ride continues along the deck instead of ending mid-wave.
    s.fallAt = this.sim.runOut > 1.32 ? 9 : this.roll() < 0.42 ? 0.12 + this.roll() * 0.7 : 9;
  }

  private move(s: NpcSurfer, dt: number, guest: { along: number; depth: number } | null): void {
    const { sim } = this;
    const { spot } = sim;
    const dir = spot.peelDir;
    const was = { along: s.along, depth: s.depth };
    let stand = 0;
    let lean = 0;
    let turn = 6;
    let paddle = 0;
    const swim = (along: number, depth: number, speed: number): number => {
      const da = along - s.along;
      const dd = depth - s.depth;
      const left = Math.hypot(da, dd);
      const step = Math.min(left, speed * dt);
      if (left > 0.01) {
        s.along += (da / left) * step;
        s.depth += (dd / left) * step;
      }
      paddle = 1;
      return left;
    };
    s.timer += dt;
    if (s.state === "wait") {
      const home = this.home(s);
      if (Math.hypot(home.along - s.along, home.depth - s.depth) > 2.5) swim(home.along, home.depth, 1.6);
    } else if (s.state === "paddle") {
      const w = s.wave!;
      const crest = sim.crestDepth(w, s.along);
      const tp = this.takeoffP();
      // Arrive together with the wave, the last strokes are the hardest
      const goal = sim.peelAt(w, tp) + ((sim.pierSpan ? 3.5 : 4.5) + s.gap) * dir;
      const inside = this.takeoffDepth(goal) + 1;
      const time = w.progress < tp ? sim.secondsTo(w, tp) : 0;
      const maxSpd = sim.pierSpan ? 5.6 : 3.4;
      swim(goal, Math.max(inside, s.depth + 1), clamp(Math.hypot(goal - s.along, inside - s.depth) / Math.max(0.6, time), 0.5, maxSpd));
      if (crest > s.depth - 1.6 * wideOf(w)) {
        s.depth = Math.max(s.depth, crest + 1.4 * wideOf(w));
        this.takeOff(s);
      } else if (!w.active) s.state = "back";
    } else if (s.state === "ride") {
      const w = s.wave!;
      const swing = s.timer * 1.55 + s.phase;
      const wall = sectionAt(spot.style, w.ride);
      // In the tube they stay low and close, on the wall they draw long turns
      const calm = wall.kind === "barrel" ? 0.35 : 1;
      const ahead = (wall.kind === "barrel" ? 2.4 : sim.pierSpan ? 3.6 : 4.6) + (sim.pierSpan ? 2.0 : 2.6) * calm * Math.sin(swing) + s.gap;
      const long = crestScale(w.peakHeight);
      let low = 1.8 + 1.25 * calm * Math.sin(swing + 1.25);
      const start = clamp(s.timer / 1.2, 0, 1);
      if (!s.air && w.ride > s.jumpAt && low < 1.1 && !sim.monster) {
        s.jumpAt = 9;
        s.air = true;
        s.airTime = 0;
        s.vy = 4.4;
        s.spin = 0;
        s.splash = 14;
      }
      low *= wideOf(w);
      if (s.air) low = 0.4 + s.airTime * 1.6;
      s.along += w.peelSpeed * dt + clamp((w.peelAlong + ahead * long * dir - s.along) * ease(dt, 1.2 + start * 3), -6 * dt, 6 * dt);
      s.depth += w.speedNow * dt + clamp((sim.crestDepth(w, s.along) + low - s.depth) * ease(dt, 7.5), -6 * dt, 6 * dt);
      stand = start;
      lean = s.air ? 0 : Math.cos(swing + 1.25) * calm * 0.8 * dir;
      const blocked = guest !== null && Math.abs(guest.along - s.along) < 5 && Math.abs(guest.depth - s.depth) < 4;
      if (!s.air && (w.ride > s.fallAt || (blocked && s.timer > 1))) this.fall(s);
      else if ((this.sim.runOut > 1.32 ? w.progress > this.sim.runOut - 0.16 : w.ride > 0.9) || !w.active) {
        s.state = "back";
        s.timer = 0;
        s.wave = null;
      }
    } else if (s.state === "crash") {
      // Tumbled towards the beach by the white water
      const push = Math.exp(-s.timer * 0.9);
      s.depth += push * 3 * dt;
      s.along += push * 1.2 * dir * dt;
      stand = 1;
      if (s.timer > 3) {
        s.state = "back";
        s.timer = 0;
        s.wave = null;
      }
    } else if (s.state === "back") {
      // Around the end of the wave, not through the middle of it
      const edge = spot.zoneLength * 0.5 * dir;
      const out = -spot.zoneDepth * 0.42;
      const home = this.home(s);
      if (s.towed) {
        if (swim(edge + 6 * dir, Math.min(s.depth, spot.zoneDepth * 0.2), 2.2) < 1) paddle = 0;
      } else if (sim.pierSpan) {
        // Quick paddle-back along the side of the pier so the pier lineup stays active
        const side = sim.pierSpan.along + 38 * dir;
        if (s.depth > home.depth + 4 && (s.along - side) * dir < -3) swim(side, s.depth - 6, 10);
        else if (s.depth > home.depth + 2) swim(side, home.depth, 10);
        else if (swim(home.along, home.depth, 10) < 3) {
          s.state = "wait";
          s.timer = 0;
        }
      } else if (s.depth > out + 4 && s.along * dir < edge * dir - 2) swim(edge + 4 * dir, s.depth - 4, 7.5);
      else if (s.depth > out + 1) swim(edge + 4 * dir, out, 7.5);
      else if (swim(home.along, out, 7.5) < 3) {
        s.state = "wait";
        s.timer = 0;
      }
    } else {
      // On the rope: always behind the jetski
      const ski = this.ski!;
      const at = sim.worldToLocal(ski.x, ski.z);
      const da = at.along - s.along;
      const dd = at.depth - s.depth;
      const d = Math.hypot(da, dd);
      if (d > ROPE) {
        const pull = Math.min(d - ROPE, 17 * dt);
        s.along += (da / d) * pull;
        s.depth += (dd / d) * pull;
      }
      stand = clamp(ski.speed / 4, 0, 1);
      lean = Math.sin(s.timer * 1.3) * 0.3;
      turn = 4;
      const w = s.wave;
      if (s.state === "towIn" && w) {
        const rel = s.depth - sim.crestDepth(w, s.along);
        if (!w.active || w.progress > 0.4) s.state = "towOut";
        else if (w.progress > TAKEOFF - 0.03 && rel > -4 && rel < 7 * wideOf(w)) {
          this.takeOff(s);
          s.timer = 1;
          ski.leg = 0;
        }
      }
    }

    if (s.air) {
      s.airTime += dt;
      s.spin += dt * 6.4;
    } else s.spin = 0;
    const ground = this.place(s, dt);
    if (s.air && ground) {
      s.air = false;
      s.splash = 18;
      if (!sim.pierSpan && this.roll() < 0.3) this.fall(s);
    }
    const va = (s.along - was.along) / Math.max(1e-4, dt);
    const vd = (s.depth - was.depth) / Math.max(1e-4, dt);
    const speed = Math.hypot(va, vd);
    s.speed += (speed - s.speed) * ease(dt, 4);
    if (speed > 0.35 && s.state !== "crash") s.yaw += wrap(this.heading(va, vd) - s.yaw) * ease(dt, turn);
    else if (s.state === "wait") s.yaw += wrap(this.heading(0.4 * dir, -1) - s.yaw) * ease(dt, 0.8);
    s.stand += (stand - s.stand) * ease(dt, stand > s.stand ? 4 : 2.4);
    s.lean += (lean - s.lean) * ease(dt, 5);
    s.stroke += dt * paddle * 5.2;
    const ahead = sim.heightAt(s.x + Math.sin(s.yaw) * 0.9, s.z + Math.cos(s.yaw) * 0.9);
    const behind = sim.heightAt(s.x - Math.sin(s.yaw) * 0.9, s.z - Math.cos(s.yaw) * 0.9);
    const slope = s.air ? clamp(-s.vy * 0.08, -0.4, 0.4) : clamp(-Math.atan2(ahead - behind, 1.8), -0.75, 0.75);
    s.pitch += (slope - s.pitch) * ease(dt, 8);
  }

  private fall(s: NpcSurfer): void {
    s.state = "crash";
    s.timer = 0;
    s.air = false;
    s.splash = 34;
  }

  /** Put the surfer on the water. True when the board touches it. */
  private place(s: NpcSurfer, dt: number): boolean {
    const { x, z } = this.sim.localToWorld(s.along, s.depth);
    s.x = x;
    s.z = z;
    const water = this.sim.heightAt(x, z) - (s.state === "crash" ? 0.35 : 0);
    if (!s.air) {
      s.y = water;
      return true;
    }
    s.vy -= GRAVITY * dt;
    s.y += s.vy * dt;
    if (s.y > water) return false;
    s.y = water;
    return s.vy < 0;
  }

  /** The jetski: waits with its surfer outside, pulls into a wave, turns away and collects them again. */
  private drive(ski: TowSki, s: NpcSurfer, dt: number): void {
    const { sim } = this;
    const { zoneLength: l, zoneDepth: d, peelDir: dir } = sim.spot;
    const home = this.home(s);
    let goal = { along: home.along + 8 * dir, depth: home.depth };
    let pace = 11;
    if (s.state === "towOut") {
      const path = [{ along: l * 0.6 * dir, depth: -d * 0.1 }, { along: l * 0.58 * dir, depth: -d * 0.8 }, { along: home.along, depth: -d * 0.95 }, goal];
      goal = path[Math.min(ski.leg, 3)]!;
      const at = sim.worldToLocal(ski.x, ski.z);
      const left = Math.hypot(goal.along - at.along, goal.depth - at.depth);
      if (left < 9 && ski.leg < 3) ski.leg += 1;
      if (ski.leg >= 3) {
        pace = clamp(left * 0.8, 0, 9);
        const wave = left < 12 ? this.freeWave(-0.34, -0.1) : null;
        if (wave) {
          this.taken.add(wave);
          s.wave = wave;
          s.state = "towIn";
          s.gap = 0;
        }
      }
    } else if (s.state === "towIn" && s.wave) {
      // In front of the crest, so that the surfer on the rope comes down its face
      const w = s.wave;
      const along = sim.peelAt(w, TAKEOFF) + 12 * dir;
      goal = { along, depth: sim.crestDepth(w, along) + 6 + 4 * wideOf(w) };
      pace = 15;
    } else if (s.state === "back") {
      const at = sim.worldToLocal(ski.x, ski.z);
      goal = { along: s.along + 3 * dir, depth: s.depth - 5 };
      const left = Math.hypot(goal.along - at.along, goal.depth - at.depth);
      pace = clamp(left, 2, 11);
      if (left < 6 && s.timer > 3) {
        s.state = "towOut";
        ski.leg = 0;
      }
    } else {
      // The surfer rides: away over the shoulder and wait outside the break
      goal = { along: l * 0.62 * dir, depth: -d * 0.05 };
      const at = sim.worldToLocal(ski.x, ski.z);
      pace = clamp(Math.hypot(goal.along - at.along, goal.depth - at.depth) * 0.7, 0, 13);
    }
    const to = sim.localToWorld(goal.along, goal.depth);
    const left = Math.hypot(to.x - ski.x, to.z - ski.z);
    if (s.state === "towIn") pace = clamp(left * 1.4, 2, 15);
    const off = left > 1.5 ? wrap(Math.atan2(to.x - ski.x, to.z - ski.z) - ski.yaw) : 0;
    const rate = clamp(off * 2.4, -1.9, 1.9) * clamp(ski.speed / 3, 0.25, 1);
    ski.yaw = wrap(ski.yaw + rate * dt);
    ski.speed += (pace * (1 - Math.min(0.55, Math.abs(off) * 0.35)) - ski.speed) * ease(dt, 1.8);
    ski.x += Math.sin(ski.yaw) * ski.speed * dt;
    ski.z += Math.cos(ski.yaw) * ski.speed * dt;
    const fx = Math.sin(ski.yaw);
    const fz = Math.cos(ski.yaw);
    const y = sim.heightAt(ski.x, ski.z);
    ski.y += (y - ski.y) * ease(dt, 14);
    const slope = -Math.atan2(sim.heightAt(ski.x + fx * 1.4, ski.z + fz * 1.4) - sim.heightAt(ski.x - fx * 1.4, ski.z - fz * 1.4), 2.8) - ski.speed * 0.006;
    ski.pitch += (slope - ski.pitch) * ease(dt, 8);
    ski.lean += (clamp(-rate * 0.3, -0.5, 0.5) - ski.lean) * ease(dt, 5);
  }
}
