/** Client-only, deterministic wandering for zoo animals (same motion outside and in the interior view). */
import type { Animal } from "../../../shared/src/index.ts";
import { animalModel } from "./zooModels.ts";

export interface Pose {
  x: number;
  z: number;
  heading: number;
  y: number;
  roll: number;
  /** 0.137: nose down while eating/drinking (radians, along the animal's own right axis). */
  pitch?: number;
}

/** 0.137: every ~minute an animal walks to the trough or water to eat/drink, or lies down to rest. */
const BREAK = 9;

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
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
  const f = 0.8 + hash(id + 3) * 0.5;
  return {
    x: radius * (0.62 * Math.sin(e * 0.9 * f + p1) + 0.38 * Math.sin(e * 1.7 * f + p2)),
    z: radius * (0.62 * Math.sin(e * 0.7 * f + p3) + 0.38 * Math.sin(e * 1.3 * f + p4)),
  };
}

/**
 * Pose inside a habitat of half-size `radius` (local coordinates, center 0,0).
 * Walk speed comes from the species; animals pause now and then (grazing).
 */
export function wanderPose(animal: Animal, time: number, radius: number, scale: number, mother?: Pose): Pose {
  const roam = roamPose(animal, time, radius, scale, mother);
  if (mother) return roam;
  const id = animal.id;
  const cycle = 46 + hash(id + 41) * 22;
  const p = ((time + hash(id + 43) * 100) % cycle + cycle) % cycle;
  if (p >= BREAK) return roam;
  const kind = (id + Math.floor((time + hash(id + 43) * 100) / cycle)) % 3;
  const w = smoothstep(0, 2.6, p) * (1 - smoothstep(BREAK - 2.2, BREAK, p));
  if (kind === 2) {
    // Rest: settle where it was when the break began, lie low and breathe slowly.
    const start = roamPose(animal, time - p, radius, scale);
    return {
      x: start.x + (roam.x - start.x) * (1 - w),
      z: start.z + (roam.z - start.z) * (1 - w),
      heading: start.heading,
      y: -0.12 * scale * w + Math.sin(time * 1.6 + id) * 0.012 * scale * w,
      roll: roam.roll * (1 - w),
      pitch: 0.05 * w,
    };
  }
  // Trough (food) and water spots near opposite corners of the habitat.
  const side = kind === 0 ? 1 : -1;
  const sx = -radius * 0.58 * side + (hash(id + 3) - 0.5) * 0.6;
  const sz = radius * 0.58 * side + (hash(id + 5) - 0.5) * 0.6;
  const x = roam.x + (sx - roam.x) * w;
  const z = roam.z + (sz - roam.z) * w;
  const there = w > 0.92;
  const toward = Math.atan2(sx - roam.x, sz - roam.z);
  const leaving = p > BREAK - 2.2;
  const heading = there ? toward : leaving ? roam.heading : toward;
  return {
    x,
    z,
    heading,
    y: there ? 0 : roam.y,
    roll: there ? 0 : roam.roll,
    // Head down at the trough, nodding while it chews / laps.
    pitch: there ? 0.32 + Math.sin(time * (kind === 0 ? 3.2 : 4.4) + id) * 0.1 : 0,
  };
}

function roamPose(animal: Animal, time: number, radius: number, scale: number, mother?: Pose): Pose {
  const model = animalModel(animal.species);
  const id = animal.id;
  if (mother) {
    // Young stay close to their mother.
    const a = time * 0.5 + hash(id) * 6.283;
    const d = 0.7 + 0.25 * Math.sin(time * 0.37 + id);
    const x = mother.x + Math.cos(a) * d * scale * 2.2;
    const z = mother.z + Math.sin(a) * d * scale * 2.2;
    return { x: clamp(x, radius), z: clamp(z, radius), heading: -a, y: hop(model.gait, time, id, scale), roll: 0 };
  }
  const k = 0.35 + hash(id + 5) * 0.2;
  const rate = model.speed / Math.max(0.6, radius);
  const t = time * rate + hash(id + 11) * 100;
  // e' = 1 − cos(k t) ∈ [0, 2]: smooth stops and starts.
  const e = t - Math.sin(k * t) / k;
  const here = base(id, e, radius);
  const next = base(id, e + 0.02, radius);
  const travelHeading = Math.atan2(next.x - here.x, next.z - here.z);
  const moving = 1 - Math.cos(k * t);
  // 0.151: Organic grazing pauses (head dips to nibble, then lifts to look around curiously) + lively stride bob/sway.
  const pauseWeight = 1 - smoothstep(0.08, 0.45, moving);
  const phase = (time * 0.65 + hash(id + 53) * 10) % 6.283;
  // Alternate between grazing nose-down and curious alert look-around during pauses
  const grazing = smoothstep(0.2, 0.8, Math.sin(phase));
  const glance = Math.sin(time * 1.15 + id * 2.3) * 0.42 * (1 - grazing * 0.7) * pauseWeight;
  const heading = travelHeading + glance;
  const walkWeight = smoothstep(0.2, 0.6, moving);
  const strideBob = walkWeight * hop(model.gait, time, id, scale);
  const idleBreath = pauseWeight * Math.sin(time * 2.1 + id) * 0.012 * scale;
  const walkRoll =
    model.gait === "waddle"
      ? Math.sin(time * 7 + id) * 0.16 * walkWeight
      : Math.sin(time * 4.8 + id) * 0.045 * walkWeight;
  const grazePitch = pauseWeight * (grazing * (0.28 + Math.sin(time * 3.8 + id) * 0.08) - (1 - grazing) * 0.06);
  const stridePitch = walkWeight * Math.sin(time * 5 + id) * 0.035;
  return {
    x: here.x,
    z: here.z,
    heading,
    y: strideBob + idleBreath,
    roll: walkRoll,
    pitch: grazePitch + stridePitch,
  };
}

function hop(gait: string, time: number, id: number, scale: number): number {
  if (gait === "hop") return Math.abs(Math.sin(time * 4.5 + id)) * 0.22 * scale;
  if (gait === "walk") return Math.abs(Math.sin(time * 5 + id)) * 0.025 * scale;
  return 0;
}

function clamp(v: number, r: number): number {
  return Math.max(-r, Math.min(r, v));
}
