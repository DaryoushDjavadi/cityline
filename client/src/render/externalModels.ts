/**
 * Frames of the visitor figures: which geometry belongs to a pose, a phase and a look. The figures
 * are built in code (characterModels.ts), nothing is downloaded.
 */
import * as THREE from "three";
import {
  CHEER_FRAMES,
  JUMP_FRAMES,
  RUN_FRAMES,
  STAND_FRAMES,
  VISITOR_HEIGHT,
  type RoleLookKey,
  VISITOR_POSE_KEYS,
  WALK_CYCLE_HEIGHT_RATIO,
  WALK_FRAMES,
} from "./visitorModels.ts";
import { buildCharacterLooks, CHARACTER_LOOK_COUNT } from "./characterModels.ts";

/** Number of distinct visitor looks. */
export const PERSON_VARIANT_COUNT = CHARACTER_LOOK_COUNT;

let ready = false;

/** World distance one full walk cycle (two steps) covers for a person scaled to `scale` × VISITOR_HEIGHT. */
export function walkCycleDistance(scale = 1): number {
  return VISITOR_HEIGHT * WALK_CYCLE_HEIGHT_RATIO * scale;
}

const IDLE_PING_PONG = [0, 1, 2, 1];
// Interned frame keys: picking a frame must not allocate a string per person per frame.
const WALK_KEYS = Array.from({ length: WALK_FRAMES }, (_, i) => `walk${i}`);
const RUN_KEYS = Array.from({ length: RUN_FRAMES }, (_, i) => `run${i}`);
const IDLE_KEYS = IDLE_PING_PONG.map((i) => `idle${i}`);
const STAND_KEYS = IDLE_PING_PONG.map((i) => `stand${Math.min(STAND_FRAMES - 1, i)}`);
const CHEER_KEYS = Array.from({ length: CHEER_FRAMES }, (_, i) => `cheer${i}`);
const JUMP_KEYS = Array.from({ length: JUMP_FRAMES }, (_, i) => `jump${i}`);

/**
 * Logical pose + animation phase (cycles, any real number) → geometry key of a baked frame.
 * Poses: idle, walk (walkL/walkR alias), sit, lie, low, swim, cheer.
 * Walk = 6 frames, idle = 3-frame sway, cheer = 5-frame clapping.
 */
export function personFrameKey(pose: string, phase = 0): string {
  const frac = phase - Math.floor(phase);
  const walking = pose === "walk" || pose === "walkL" || pose === "walkR";
  if (pose === "run") return RUN_KEYS[Math.min(RUN_FRAMES - 1, Math.floor(frac * RUN_FRAMES))]!;
  if (walking) return WALK_KEYS[Math.min(WALK_FRAMES - 1, Math.floor(frac * WALK_FRAMES))]!;
  if (pose === "stand") return STAND_KEYS[Math.floor(frac * STAND_KEYS.length)] ?? "stand0";
  if (pose === "idle") return IDLE_KEYS[Math.floor(frac * IDLE_KEYS.length)] ?? "idle0";
  if (pose === "cheer") return CHEER_KEYS[Math.min(CHEER_FRAMES - 1, Math.floor(frac * CHEER_FRAMES))]!;
  if (pose === "jump") return JUMP_KEYS[Math.min(JUMP_FRAMES - 1, Math.floor(frac * JUMP_FRAMES))]!;
  if (pose === "sit" || pose === "lie") return "sit";
  return "idle0";
}

/** Every geometry key the current people set provides (for building one InstancedMesh each). */
export function externalPersonPoseKeys(): string[] {
  return [...VISITOR_POSE_KEYS];
}

/** Frame key to fall back to when a requested frame has no mesh. */
export function personIdleKey(): string {
  return "idle0";
}

/** Keys: `${pose}:${variant}`. */
const personCache = new Map<string, THREE.BufferGeometry>();
let loading: Promise<void> | null = null;

export type { RoleLookKey };

export function externalRoleGeometry(role: RoleLookKey, pose: string): THREE.BufferGeometry | null {
  return personCache.get(`${pose}:role:${role}`)
    ?? personCache.get(`${personIdleKey()}:role:${role}`)
    ?? externalPersonGeometry(pose, 0);
}

export function externalPersonGeometry(pose: string, variant = 0): THREE.BufferGeometry | null {
  const v = ((variant % PERSON_VARIANT_COUNT) + PERSON_VARIANT_COUNT) % PERSON_VARIANT_COUNT;
  return personCache.get(`${pose}:${v}`) ?? personCache.get(`${personIdleKey()}:${v}`) ?? null;
}

export function externalPeopleReady(): boolean {
  return personCache.size > 0;
}

/** True once the figures are built; their walk frames already contain the bob. */
export function externalPeopleAnimated(): boolean {
  return ready;
}

/** Stable visitor look from world position / cloth tint. */
export function personVariantIndex(seed: number): number {
  return ((seed % PERSON_VARIANT_COUNT) + PERSON_VARIANT_COUNT) % PERSON_VARIANT_COUNT;
}

/** Build all figures once. Safe to call multiple times. */
export function loadExternalModels(): Promise<void> {
  loading ??= (async () => {
    try {
      for (const [key, geo] of buildCharacterLooks()) personCache.set(key, geo);
      ready = true;
    } catch (error) {
      console.warn("[externalModels] figures failed", error);
    }
  })();
  return loading;
}
