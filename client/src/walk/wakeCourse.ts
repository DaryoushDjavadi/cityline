/**
 * Floating obstacles beside the wake: kickers to jump from and sliders to grind along.
 * They lie where a rider passes who holds the board outside the wave, left and right in turns.
 */
import * as THREE from "three";
import { findSurfSpots, type CityState } from "../../../shared/src/index.ts";
import { STYLE } from "../render/modelStyle.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import { WAKE_REST } from "./wakeTrail.ts";
import { AutoLoopBoatController, WAKE_WATER_Y, clearOfSurf, isSafeOpenWater } from "./wakeboardBoat.ts";

export type WakeObstacleKind = "kicker" | "slider";

export interface WakeObstacle {
  kind: WakeObstacleKind;
  x: number;
  z: number;
  /** Direction the rider comes along. */
  yaw: number;
  /** 1 = right of the boat, -1 = left. */
  side: 1 | -1;
}

export interface WakeContact {
  obstacle: WakeObstacle;
  /** Height above WAKE_WATER_Y, like the wake. */
  height: number;
  /** 0 at the entry, 1 at the far end. */
  along: number;
  /** Metres beside the centre line, + = right. */
  beside: number;
}

export const KICKER = { length: 6.4, width: 4.6, height: 1.9 } as const;
export const SLIDER = { length: 15, width: 2.6, height: 0.8, ramp: 3 } as const;
/** Rope angle at which a rider meets them. */
export const COURSE_ANGLE = 0.74;
const COUNT = 6;

/** Height of the deck at a share of its length. */
export function deckHeight(kind: WakeObstacleKind, along: number): number {
  if (along < 0 || along > 1) return 0;
  if (kind === "kicker") return KICKER.height * Math.pow(along, 1.5);
  const s = Math.min(1, (along * SLIDER.length) / SLIDER.ramp);
  return SLIDER.height * s * s * (3 - 2 * s);
}

/** Drive the loop once and note where riders on both sides would pass. */
export function planWakeCourse(city: CityState, loop: { x: number; z: number }[], ropeLength: number): WakeObstacle[] {
  const boat = new AutoLoopBoatController(loop.map((p) => ({ ...p })), 16.5);
  const track: { x: number; z: number; yaw: number }[] = [];
  let way = 0;
  const start = { x: boat.state.x, z: boat.state.z };
  let last = { ...start };
  for (let i = 0; i < 1500; i += 1) {
    const s = boat.step(0.05, 0);
    way += Math.hypot(s.x - last.x, s.z - last.z);
    last = { x: s.x, z: s.z };
    track.push({ x: s.x, z: s.z, yaw: s.yaw });
    if (way > 60 && Math.hypot(s.x - start.x, s.z - start.z) < 2) break;
  }
  const at = (i: number, side: number): { x: number; z: number } => {
    const t = track[((i % track.length) + track.length) % track.length]!;
    return { x: t.x - Math.sin(t.yaw + COURSE_ANGLE * side) * ropeLength, z: t.z - Math.cos(t.yaw + COURSE_ANGLE * side) * ropeLength };
  };
  const surf = findSurfSpots(city);
  const out: WakeObstacle[] = [];
  for (let n = 0; n < COUNT; n += 1) {
    const side: 1 | -1 = n % 2 === 0 ? 1 : -1;
    const kind: WakeObstacleKind = n % 4 < 2 ? "kicker" : "slider";
    // Shift a little along the way when the place itself is too tight
    for (let shift = 0; shift < 5; shift += 1) {
      const i = Math.floor(((n + 0.7) / COUNT) * track.length) + shift * 9;
      const p = at(i, side);
      const a = at(i - 3, side);
      const b = at(i + 3, side);
      const fits = isSafeOpenWater(city, p.x, p.z, 11) && clearOfSurf(surf, p.x, p.z, 8)
        && out.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > 26)
        // The boat must never pass over it
        && track.every((t) => Math.hypot(t.x - p.x, t.z - p.z) > 5.5);
      if (!fits) continue;
      out.push({ kind, side, x: p.x, z: p.z, yaw: Math.atan2(b.x - a.x, b.z - a.z) });
      break;
    }
  }
  return out;
}

/** The obstacle under this place, if any. */
export function wakeContact(list: readonly WakeObstacle[], x: number, z: number): WakeContact | null {
  for (const o of list) {
    const size = o.kind === "kicker" ? KICKER : SLIDER;
    const dx = x - o.x;
    const dz = z - o.z;
    const fx = Math.sin(o.yaw);
    const fz = Math.cos(o.yaw);
    const along = (dx * fx + dz * fz) / size.length + 0.5;
    const beside = -dx * fz + dz * fx;
    if (along < 0 || along > 1 || Math.abs(beside) > size.width / 2) continue;
    return { obstacle: o, height: deckHeight(o.kind, along) + WAKE_REST, along, beside };
  }
  return null;
}

/** Deck as a solid ribbon with side walls. */
function deckGeometry(kind: WakeObstacleKind, half: number, from: number, to: number, lift: number): THREE.BufferGeometry {
  const size = kind === "kicker" ? KICKER : SLIDER;
  const steps = 14;
  const pos: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]): void => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); };
  const point = (i: number, side: number, top: boolean): number[] => {
    const t = from + ((to - from) * i) / steps;
    return [side * half, top ? deckHeight(kind, t) + lift : -0.35, (t - 0.5) * size.length];
  };
  for (let i = 0; i < steps; i += 1) {
    quad(point(i, -1, true), point(i + 1, -1, true), point(i + 1, 1, true), point(i, 1, true));
    quad(point(i, 1, true), point(i + 1, 1, true), point(i + 1, 1, false), point(i, 1, false));
    quad(point(i, -1, false), point(i + 1, -1, false), point(i + 1, -1, true), point(i, -1, true));
  }
  quad(point(steps, -1, false), point(steps, 1, false), point(steps, 1, true), point(steps, -1, true));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

export class WakeCourse {
  readonly group = new THREE.Group();
  private readonly items: { o: WakeObstacle; root: THREE.Group; flag: THREE.Object3D; down: number }[] = [];
  private time = 0;

  constructor(readonly obstacles: readonly WakeObstacle[]) {
    const paint = (color: number): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: 0.6, side: THREE.DoubleSide });
    const mats = { red: paint(STYLE.brick), yellow: paint(STYLE.yellow), cream: paint(STYLE.cream), teal: paint(STYLE.teal), plum: paint(STYLE.plum) };
    const add = (root: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      root.add(mesh);
      return mesh;
    };
    for (const o of obstacles) {
      const root = new THREE.Group();
      const kicker = o.kind === "kicker";
      const size = kicker ? KICKER : SLIDER;
      const half = size.width / 2;
      add(root, deckGeometry(o.kind, half * (kicker ? 1 : 0.62), 0, 1, 0), kicker ? mats.cream : mats.teal);
      // Painted lane down the middle and a coloured edge at the end
      add(root, deckGeometry(o.kind, half * (kicker ? 0.36 : 0.2), 0.04, kicker ? 0.86 : 1, 0.025), kicker ? mats.red : mats.yellow);
      if (kicker) add(root, deckGeometry(o.kind, half, 0.88, 1, 0.03), mats.yellow);
      // Floats on both sides
      for (const side of [-1, 1]) {
        const float = add(root, new THREE.CapsuleGeometry(0.3, size.length - 1.2, 4, 10), mats.plum);
        float.rotation.x = Math.PI / 2;
        float.position.set(side * half * (kicker ? 1.05 : 0.86), 0.05, 0);
      }
      // Flag at the far outer corner: seen from afar, out of the way of the camera
      const pole = add(root, new THREE.CylinderGeometry(0.05, 0.06, 4.2, 6), mats.cream);
      pole.position.set(-o.side * (half + 0.55), 1.9, size.length / 2);
      const flag = add(root, new THREE.PlaneGeometry(1.1, 0.7).translate(0.55, 0, 0), kicker ? mats.red : mats.teal);
      flag.position.set(-o.side * (half + 0.55), 3.6, size.length / 2);
      root.position.set(o.x, WAKE_WATER_Y + WAKE_REST, o.z);
      root.rotation.y = o.yaw;
      this.group.add(root);
      this.items.push({ o, root, flag, down: 0 });
    }
  }

  contact(x: number, z: number): WakeContact | null {
    const hit = wakeContact(this.obstacles, x, z);
    if (!hit) return null;
    const item = this.items.find((entry) => entry.o === hit.obstacle)!;
    return item.down > 0.3 ? null : hit;
  }

  /** Next obstacle in front of the rider, with its distance. */
  next(x: number, z: number, yaw: number): { obstacle: WakeObstacle; dist: number } | null {
    let best: { obstacle: WakeObstacle; dist: number } | null = null;
    for (const o of this.obstacles) {
      const dx = o.x - x;
      const dz = o.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist > 55 || (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / Math.max(0.01, dist) < 0.75) continue;
      if (!best || dist < best.dist) best = { obstacle: o, dist };
    }
    return best;
  }

  /** Bob on the water. When a player steers the boat at one of them it dives under the hull. */
  update(dt: number, boatX: number, boatZ: number): void {
    this.time += dt;
    this.items.forEach((item, i) => {
      const under = Math.hypot(boatX - item.o.x, boatZ - item.o.z) < 9.5 && this.boatHits(item.o, boatX, boatZ);
      item.down += ((under ? 1 : 0) - item.down) * Math.min(1, dt * (under ? 9 : 1.4));
      item.root.position.y = WAKE_WATER_Y + WAKE_REST + Math.sin(this.time * 1.7 + i) * 0.04 - item.down * 3;
      item.root.rotation.z = Math.sin(this.time * 1.3 + i * 2) * 0.012;
      item.flag.rotation.y = Math.PI * 0.62 + Math.sin(this.time * 3.1 + i) * 0.22;
    });
  }

  private boatHits(o: WakeObstacle, x: number, z: number): boolean {
    const size = o.kind === "kicker" ? KICKER : SLIDER;
    const dx = x - o.x;
    const dz = z - o.z;
    const along = dx * Math.sin(o.yaw) + dz * Math.cos(o.yaw);
    const beside = -dx * Math.cos(o.yaw) + dz * Math.sin(o.yaw);
    return Math.abs(along) < size.length / 2 + 4 && Math.abs(beside) < size.width / 2 + 2.4;
  }

  dispose(): void {
    this.group.removeFromParent();
    disposeObject3D(this.group);
  }
}
