/**
 * Client-only, deterministic organic wandering & behavioral states for zoo animals.
 * 0.165: Richer behavioral cycle — Roaming, Grazing/Feeding, Drinking, Resting/Napping,
 * and Fence Curiosity (walking near the perimeter & looking curiously toward visitors),
 * with per-animal seeded frequencies, smooth heading transitions, and strict fence bounds.
 */
import type { Animal } from "../../../shared/src/index.ts";
import { animalModel } from "./zooModels.ts";

export interface Pose {
  x: number;
  z: number;
  heading: number;
  y: number;
  roll: number;
  /** Nose down while eating/drinking/grazing, slight lift when alert/curious. */
  pitch?: number;
  /** Subtle procedural breathing/stretch scale multiplier (1 = neutral). */
  breath?: number;
  /** 0.173: 0 = standing/resting/grazing, 1 = actively moving (drives species walk/swim/hop/waddle frames). */
  moving?: number;
  /** 0.173: Continuous gait phase in radians for multi-frame leg/wing/flipper animation. */
  gaitPhase?: number;
  /** Wählt die Fress- oder Schlaf-Pose des Modells. */
  action?: "eat" | "sleep";
}

const BREAK = 10.5;

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * t;
}

function hash(n: number): number {
  let h = (n | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function base(id: number, e: number, radius: number): { x: number; z: number } {
  const p1 = hash(id) * 6.283;
  const p2 = hash(id + 7) * 6.283;
  const p3 = hash(id + 13) * 6.283;
  const p4 = hash(id + 29) * 6.283;
  const f = 0.78 + hash(id + 3) * 0.48;
  const r = radius * 0.9;
  return {
    x: clamp(r * (0.62 * Math.sin(e * 0.88 * f + p1) + 0.38 * Math.sin(e * 1.65 * f + p2)), radius * 0.92),
    z: clamp(r * (0.62 * Math.sin(e * 0.72 * f + p3) + 0.38 * Math.sin(e * 1.32 * f + p4)), radius * 0.92),
  };
}

/**
 * Pose inside a habitat of half-size radius (local coordinates, center 0,0).
 * Smoothly blends between roaming, grazing, feeding, drinking, resting, and fence curiosity.
 */
export function wanderPose(animal: Animal, time: number, radius: number, scale: number, mother?: Pose): Pose {
  const roam = roamPose(animal, time, radius, scale, mother);
  if (mother) return roam;
  const id = animal.id;
  const cycle = 36 + hash(id + 41) * 24;
  const offset = hash(id + 43) * 100;
  const p = (((time + offset) % cycle) + cycle) % cycle;
  if (p >= BREAK) return roam;
  const epoch = Math.floor((time + offset) / cycle);
  const kind = (id + epoch) % 4; // 0 = eat, 1 = drink, 2 = rest/nap, 3 = fence curiosity
  const w = smoothstep(0, 2.8, p) * (1 - smoothstep(BREAK - 2.4, BREAK, p));
  const breathFreq = 1.45 + hash(id + 61) * 0.75;

  if (kind === 2) {
    // Rest / Nap: settle smoothly, lower body, breathe rhythmically with drowsy head sway.
    const start = roamPose(animal, time - p, radius, scale);
    const breathWave = Math.sin(time * breathFreq + id * 1.7);
    return {
      x: clamp(start.x + (roam.x - start.x) * (1 - w), radius * 0.92),
      z: clamp(start.z + (roam.z - start.z) * (1 - w), radius * 0.92),
      heading: lerpAngle(roam.heading, start.heading + Math.sin(time * 0.45 + id) * 0.14, w),
      y: -0.14 * scale * w + breathWave * 0.015 * scale * w,
      roll: roam.roll * (1 - w) + Math.sin(time * 0.55 + id) * 0.04 * w,
      pitch: 0.06 * w + breathWave * 0.025 * w,
      breath: 1 + breathWave * 0.028 * w,
      action: w > 0.7 ? "sleep" : undefined,
      moving: (roam.moving ?? 0) * (1 - w),
      gaitPhase: roam.gaitPhase,
    };
  }

  if (kind === 3) {
    // Fence curiosity: walk toward a perimeter edge, pause, turn outward to inspect visitors!
    const edge = (id + epoch) % 4;
    const along = (hash(id + epoch * 17 + 9) - 0.5) * radius * 1.25;
    const near = radius * 0.84;
    const sx = edge === 0 ? along : edge === 1 ? near : edge === 2 ? along : -near;
    const sz = edge === 0 ? -near : edge === 1 ? along : edge === 2 ? near : along;
    const outHeading = edge === 0 ? Math.PI : edge === 1 ? Math.PI / 2 : edge === 2 ? 0 : -Math.PI / 2;
    const x = clamp(roam.x + (sx - roam.x) * w, radius * 0.92);
    const z = clamp(roam.z + (sz - roam.z) * w, radius * 0.92);
    const there = w > 0.88;
    const toward = Math.atan2(sx - roam.x, sz - roam.z);
    const curiousLook = outHeading + Math.sin(time * (1.25 + hash(id + 71) * 0.5) + id) * 0.42;
    const leaving = p > BREAK - 2.4;
    const heading = there ? curiousLook : leaving ? lerpAngle(curiousLook, roam.heading, 1 - w) : lerpAngle(roam.heading, toward, w);
    return {
      x,
      z,
      heading,
      y: there ? Math.sin(time * breathFreq + id) * 0.01 * scale : roam.y,
      roll: there ? Math.sin(time * 0.9 + id) * 0.045 : roam.roll,
      // Alert slight head-up curiosity tilt while looking at visitors
      pitch: there ? -0.07 + Math.sin(time * 1.8 + id) * 0.035 : 0,
      breath: 1 + Math.sin(time * breathFreq + id) * 0.016,
      moving: there ? 0 : 0.9,
      gaitPhase: roam.gaitPhase,
    };
  }

  // Feed (0) or Drink (1) at opposite habitat corners.
  const side = kind === 0 ? 1 : -1;
  const sx = clamp(-radius * 0.56 * side + (hash(id + 3) - 0.5) * 0.55, radius * 0.9);
  const sz = clamp(radius * 0.56 * side + (hash(id + 5) - 0.5) * 0.55, radius * 0.9);
  const x = clamp(roam.x + (sx - roam.x) * w, radius * 0.92);
  const z = clamp(roam.z + (sz - roam.z) * w, radius * 0.92);
  const there = w > 0.9;
  const toward = Math.atan2(sx - roam.x, sz - roam.z);
  const leaving = p > BREAK - 2.4;
  const heading = there ? toward : leaving ? lerpAngle(toward, roam.heading, 1 - w) : lerpAngle(roam.heading, toward, w);
  const chewFreq = (kind === 0 ? 3.1 : 4.2) + hash(id + 77) * 0.9;
  return {
    x,
    z,
    heading,
    y: there ? 0 : roam.y,
    roll: there ? Math.sin(time * 1.6 + id) * 0.025 : roam.roll,
    pitch: there ? 0.32 + Math.sin(time * chewFreq + id) * 0.11 : 0,
    action: there ? "eat" : undefined,
    breath: 1 + Math.sin(time * breathFreq + id) * 0.015,
    moving: there ? 0 : 0.9,
    gaitPhase: roam.gaitPhase,
  };
}

function roamPose(animal: Animal, time: number, radius: number, scale: number, mother?: Pose): Pose {
  const model = animalModel(animal.species);
  const id = animal.id;
  const breathFreq = 1.65 + hash(id + 67) * 0.85;
  if (mother) {
    // Young stay playfully close to their mother with individual hop/orbit rhythm.
    const speed = 0.44 + hash(id + 19) * 0.22;
    const a = time * speed + hash(id) * 6.283;
    const d = 0.72 + 0.24 * Math.sin(time * (0.35 + hash(id + 23) * 0.2) + id);
    const x = mother.x + Math.cos(a) * d * scale * 2.2;
    const z = mother.z + Math.sin(a) * d * scale * 2.2;
    return {
      x: clamp(x, radius * 0.92),
      z: clamp(z, radius * 0.92),
      heading: -a,
      y: hop(model.gait, time, id, scale),
      roll: Math.sin(time * 5.2 + id) * 0.05,
      breath: 1 + Math.sin(time * breathFreq + id) * 0.018,
      moving: 1,
      gaitPhase: time * 6.4 + id * 1.7,
    };
  }
  const k = 0.32 + hash(id + 5) * 0.24;
  const speedVar = 0.82 + hash(id + 31) * 0.36;
  const rate = (model.speed * speedVar) / Math.max(0.6, radius);
  const t = time * rate + hash(id + 11) * 100;
  const e = t - Math.sin(k * t) / k;
  const here = base(id, e, radius);
  const next = base(id, e + 0.025, radius);
  const travelHeading = Math.atan2(next.x - here.x, next.z - here.z);
  const moving = 1 - Math.cos(k * t);
  const pauseWeight = 1 - smoothstep(0.08, 0.45, moving);
  const phase = (time * (0.58 + hash(id + 59) * 0.22) + hash(id + 53) * 10) % 6.283;
  const grazing = smoothstep(0.22, 0.78, Math.sin(phase));
  const glance = Math.sin(time * (1.05 + hash(id + 73) * 0.45) + id * 2.3) * 0.46 * (1 - grazing * 0.7) * pauseWeight;
  const heading = travelHeading + glance;
  const walkWeight = smoothstep(0.2, 0.6, moving);
  const strideBob = walkWeight * hop(model.gait, time, id, scale);
  const idleBreath = pauseWeight * Math.sin(time * breathFreq + id) * 0.013 * scale;
  const gaitFreq = 4.5 + hash(id + 83) * 1.3;
  const walkRoll =
    model.gait === "waddle"
      ? Math.sin(time * (gaitFreq * 1.45) + id) * 0.17 * walkWeight
      : model.gait === "swim"
        ? Math.sin(time * (gaitFreq * 0.85) + id) * 0.08 * walkWeight
        : Math.sin(time * gaitFreq + id) * 0.048 * walkWeight;
  const grazePitch = pauseWeight * (grazing * (0.28 + Math.sin(time * 3.6 + id) * 0.085) - (1 - grazing) * 0.065);
  const stridePitch = walkWeight * Math.sin(time * gaitFreq + id) * 0.036;
  return {
    x: here.x,
    z: here.z,
    heading,
    y: strideBob + idleBreath,
    roll: walkRoll,
    pitch: grazePitch + stridePitch,
    action: pauseWeight > 0.7 && grazing > 0.6 ? "eat" : undefined,
    breath: 1 + Math.sin(time * breathFreq + id) * 0.016,
    moving: walkWeight,
    gaitPhase: time * gaitFreq + id * 1.37,
  };
}

function hop(gait: string, time: number, id: number, scale: number): number {
  const freq = 4.2 + hash(id + 89) * 1.1;
  if (gait === "hop") return Math.abs(Math.sin(time * freq + id)) * 0.23 * scale;
  if (gait === "walk") return Math.abs(Math.sin(time * (freq + 0.6) + id)) * 0.028 * scale;
  return 0;
}

function clamp(v: number, r: number): number {
  return Math.max(-r, Math.min(r, v));
}
