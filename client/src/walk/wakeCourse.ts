/**
 * Floating obstacles beside the wake: kickers to jump from and sliders to grind along.
 * They lie where a rider passes who holds the board outside the wave, left and right in turns.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { deckHeight, findSurfSpots, isKicker, pathNear, pathPoint, routePath, wayPath, WAKE_KINDS, WAKE_SHAPES, type BoatRoute, type CityState, type WakeKind } from "../../../shared/src/index.ts";
import { STYLE } from "../render/modelStyle.ts";
import { WAKE_REST } from "./wakeTrail.ts";
import { AutoLoopBoatController, WAKE_WATER_Y, clearOfSurf, isSafeOpenWater } from "./wakeboardBoat.ts";

export interface WakeObstacle {
  kind: WakeKind;
  x: number;
  z: number;
  /** Direction the rider comes along. */
  yaw: number;
  /** 1 = right of the boat, -1 = left. */
  side: 1 | -1;
  /** Height of the model origin for one standing on land; without it the piece floats on the water. */
  y?: number;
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

/** Rope angle at which a rider meets them. */
export const COURSE_ANGLE = 0.74;
const COUNT = 6;

/** Drive the loop once and note where riders on both sides would pass. */
export function planWakeCourse(city: CityState, loop: { x: number; z: number }[], ropeLength: number, own: readonly WakeObstacle[] = []): WakeObstacle[] {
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
    const kind: WakeKind = n % 4 < 2 ? "kicker" : "slider";
    // Shift a little along the way when the place itself is too tight
    for (let shift = 0; shift < 5; shift += 1) {
      const i = Math.floor(((n + 0.7) / COUNT) * track.length) + shift * 9;
      const p = at(i, side);
      const a = at(i - 3, side);
      const b = at(i + 3, side);
      const fits = isSafeOpenWater(city, p.x, p.z, 11) && clearOfSurf(surf, p.x, p.z, 8)
        && [...out, ...own].every((o) => Math.hypot(o.x - p.x, o.z - p.z) > 26)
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
    const size = WAKE_SHAPES[o.kind];
    const dx = x - o.x;
    const dz = z - o.z;
    const fx = Math.sin(o.yaw);
    const fz = Math.cos(o.yaw);
    const along = (dx * fx + dz * fz) / size.length + 0.5;
    const beside = -dx * fz + dz * fx;
    if (along < 0 || along > 1 || Math.abs(beside) > size.width / 2) continue;
    const base = o.y !== undefined ? o.y - WAKE_WATER_Y : 0;
    return { obstacle: o, height: base + deckHeight(o.kind, along) + WAKE_REST, along, beside };
  }
  return null;
}

/** Deck as a solid ribbon with side walls. Positive `thickness` builds a floating bar; otherwise the wall drops to `bottomY`. */
function deckGeometry(kind: WakeKind, half: number, from: number, to: number, lift: number, thickness = 0, bottomY = -0.35): THREE.BufferGeometry {
  const steps = kind === "rainbow" || kind === "uprail" || kind === "rooftop" ? 22 : 16;
  const pos: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]): void => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); };
  const point = (i: number, side: number, top: boolean): number[] => {
    const t = from + ((to - from) * i) / steps;
    const y = deckHeight(kind, t) + lift;
    return [side * half, top ? y : thickness > 0 ? Math.max(bottomY, y - thickness) : bottomY, (t - 0.5) * WAKE_SHAPES[kind].length];
  };
  for (let i = 0; i < steps; i += 1) {
    quad(point(i, -1, true), point(i + 1, -1, true), point(i + 1, 1, true), point(i, 1, true));
    quad(point(i, 1, false), point(i, 1, true), point(i + 1, 1, true), point(i + 1, 1, false));
    quad(point(i, -1, false), point(i + 1, -1, false), point(i + 1, -1, true), point(i, -1, true));
  }
  quad(point(0, -1, false), point(0, -1, true), point(0, 1, true), point(0, 1, false));
  quad(point(steps, -1, false), point(steps, 1, false), point(steps, 1, true), point(steps, -1, true));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

const shapes = new Map<string, THREE.BufferGeometry>();

/**
 * The finished obstacle in one piece with its colours, front end at -z.
 * On water (`floating = true`) every obstacle carries float pontoons underneath and a marker flag on `side`.
 * On land (`floating = false`) it sits cleanly on the ground with steel feet/base and no pontoons.
 */
export function wakePieceGeometry(kind: WakeKind, side: 1 | -1 = 1, floating = true): THREE.BufferGeometry {
  const key = `${kind}:${side}:${floating ? "w" : "l"}`;
  const known = shapes.get(key);
  if (known) return known;
  const parts: THREE.BufferGeometry[] = [];
  const add = (raw: THREE.BufferGeometry, color: number): void => {
    const geo = raw.index ? raw.toNonIndexed() : raw;
    geo.deleteAttribute("uv");
    const c = new THREE.Color(color);
    geo.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: geo.attributes.position!.count }, () => [c.r, c.g, c.b]).flat(), 3));
    parts.push(geo);
  };
  const { length, width } = WAKE_SHAPES[kind];
  const half = width / 2;
  const jump = isKicker(kind);
  const pipe = kind === "rail" || kind === "rainbow" || kind === "uprail" || kind === "flatbar";
  const floorY = floating ? -0.35 : 0;

  if (jump || kind === "table" || kind === "rooftop") {
    const lane = kind === "kicker" ? STYLE.brick : kind === "big" ? STYLE.teal : kind === "rooftop" ? STYLE.brick : STYLE.yellow;
    const base = kind === "rooftop" ? STYLE.teal : STYLE.cream;
    add(deckGeometry(kind, half, 0, 1, 0, 0, floorY), base);
    add(deckGeometry(kind, half * 0.36, 0.04, jump ? 0.86 : 0.96, 0.025, 0.06, floorY), lane);
    if (jump) add(deckGeometry(kind, half, 0.88, 1, 0.03, 0.08, floorY), STYLE.yellow);
    else for (const from of [0.01, 0.93]) add(deckGeometry(kind, half, from, from + 0.06, 0.03, 0.08, floorY), kind === "rooftop" ? STYLE.yellow : STYLE.brick);
  } else if (kind === "slider") {
    add(deckGeometry(kind, half * 0.62, 0, 1, 0, 0, floorY), STYLE.teal);
    add(deckGeometry(kind, half * 0.2, 0.04, 1, 0.025, 0.06, floorY), STYLE.yellow);
  } else {
    // A pipe/rail on legs: open underneath
    const barHalf = kind === "flatbar" ? 0.16 : kind === "uprail" ? 0.22 : 0.3;
    const barThick = kind === "flatbar" ? 0.18 : 0.28;
    const barColor = kind === "rail" ? STYLE.brick : kind === "uprail" ? STYLE.teal : kind === "flatbar" ? STYLE.brick : STYLE.yellow;
    add(deckGeometry(kind, barHalf, 0, 1, 0, barThick, floorY), barColor);
    const legStep = kind === "flatbar" ? 0.22 : 0.19;
    for (let t = 0.12; t < 0.95; t += legStep) {
      const high = deckHeight(kind, t);
      if (high > 0.22) {
        const z = (t - 0.5) * length;
        const legH = high - floorY;
        add(new THREE.CylinderGeometry(0.08, 0.09, legH, 6).translate(0, floorY + legH / 2, z), STYLE.cream);
        if (!floating) {
          // Clean steel base plate resting flush on the ground
          add(new THREE.BoxGeometry(0.68, 0.045, 0.36).translate(0, 0.022, z), STYLE.plum);
        }
      }
    }
  }

  if (floating) {
    // Logical float pontoons + crossbars underneath every obstacle on water
    const apart = pipe ? 0.92 : half * (kind === "slider" ? 0.86 : 1.04);
    const pontoonR = pipe ? 0.26 : 0.3;
    for (const s of [-1, 1]) {
      add(new THREE.CapsuleGeometry(pontoonR, Math.max(2, length - 1.2), 3, 8).rotateX(Math.PI / 2).translate(s * apart, 0.04, 0), STYLE.plum);
      // Bright yellow buoyancy bands so the float drums read clearly on water
      for (const band of [-0.32, 0.32]) {
        add(new THREE.CylinderGeometry(pontoonR + 0.02, pontoonR + 0.02, 0.45, 8).rotateX(Math.PI / 2).translate(s * apart, 0.04, band * length), STYLE.yellow);
      }
    }
    const crossCount = pipe ? [0.16, 0.5, 0.84] : [0.2, 0.8];
    for (const t of crossCount) {
      add(new THREE.BoxGeometry(apart * 2 + 0.12, 0.11, 0.28).translate(0, 0.04, (t - 0.5) * length), STYLE.plum);
    }
    // Flag at the far outer corner on water: seen from afar, out of the way of the camera
    const out = -side * (half + 0.55);
    add(new THREE.CylinderGeometry(0.05, 0.06, 4.2, 5).translate(out, 1.9, length / 2), STYLE.cream);
    add(new THREE.BoxGeometry(1.1, 0.7, 0.04).translate(0.55, 0, 0).rotateY(Math.PI * 0.62).translate(out, 3.6, length / 2), jump ? STYLE.brick : STYLE.teal);
  }
  const geo = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  shapes.set(key, geo);
  return geo;
}

const PAINT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });

/** Obstacles on the water: one draw for all of a kind. */
export class WakeCourse {
  readonly group = new THREE.Group();
  private readonly items: { o: WakeObstacle; mesh: THREE.InstancedMesh; slot: number; down: number; near: boolean }[] = [];
  private readonly dummy = new THREE.Object3D();
  private time = 0;

  constructor(readonly obstacles: readonly WakeObstacle[], private readonly extraContact?: (x: number, z: number) => WakeContact | null) {
    const kinds = new Map<string, WakeObstacle[]>();
    for (const o of obstacles) {
      const k = `${o.kind}:${o.side}:${o.y === undefined ? "w" : "l"}`;
      kinds.set(k, [...(kinds.get(k) ?? []), o]);
    }
    for (const list of kinds.values()) {
      const first = list[0]!;
      const mesh = new THREE.InstancedMesh(wakePieceGeometry(first.kind, first.side, first.y === undefined), PAINT, list.length);
      mesh.castShadow = mesh.receiveShadow = true;
      list.forEach((o, slot) => {
        const item = { o, mesh, slot, down: 0, near: false };
        this.items.push(item);
        this.lay(item, 0, 0);
      });
      mesh.computeBoundingSphere();
      this.group.add(mesh);
    }
  }

  private lay(item: (typeof this.items)[number], bob: number, tilt: number): void {
    this.dummy.position.set(item.o.x, item.o.y ?? WAKE_WATER_Y + WAKE_REST + bob - item.down * 5, item.o.z);
    this.dummy.rotation.set(0, item.o.yaw, tilt, "YXZ");
    this.dummy.updateMatrix();
    item.mesh.setMatrixAt(item.slot, this.dummy.matrix);
    item.mesh.instanceMatrix.needsUpdate = true;
  }

  contact(x: number, z: number): WakeContact | null {
    const hit = wakeContact(this.obstacles, x, z);
    if (hit) {
      const item = this.items.find((entry) => entry.o === hit.obstacle)!;
      if (item.down <= 0.3) return hit;
    }
    return this.extraContact?.(x, z) ?? null;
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

  /** Bob on the water close to (x, z). A boat that heads for one of them pushes it under the hull. */
  update(dt: number, x: number, z: number, boats: readonly { x: number; z: number }[]): void {
    this.time += dt;
    this.items.forEach((item, i) => {
      const { o } = item;
      if (o.y !== undefined) return;
      const near = Math.abs(o.x - x) < 170 && Math.abs(o.z - z) < 170;
      if (!near && !item.near && item.down < 0.01) return;
      item.near = near;
      const under = boats.some((boat) => Math.hypot(boat.x - o.x, boat.z - o.z) < 14 && this.boatHits(o, boat.x, boat.z));
      item.down += ((under ? 1 : 0) - item.down) * Math.min(1, dt * (under ? 9 : 1.4));
      this.lay(item, Math.sin(this.time * 1.7 + i) * 0.04, Math.sin(this.time * 1.3 + i * 2) * 0.012);
    });
  }

  private boatHits(o: WakeObstacle, x: number, z: number): boolean {
    const size = WAKE_SHAPES[o.kind];
    const dx = x - o.x;
    const dz = z - o.z;
    const along = dx * Math.sin(o.yaw) + dz * Math.cos(o.yaw);
    const beside = -dx * Math.cos(o.yaw) + dz * Math.sin(o.yaw);
    return Math.abs(along) < size.length / 2 + 4 && Math.abs(beside) < size.width / 2 + 2.4;
  }

  dispose(): void {
    this.group.removeFromParent();
    // Shapes and paint are shared by all of them
    for (const mesh of this.group.children) (mesh as THREE.InstancedMesh).dispose();
  }
}

/** The flat list of a route as obstacles. The flag stands away from the boat. */
export function routeObstacles(points: readonly number[], pieces: readonly number[], cable = false): WakeObstacle[] {
  const path = points.length >= 6 ? wayPath(points, cable) : null;
  return Array.from({ length: pieces.length / 4 }, (_, i) => {
    const [x, z, yaw, kind] = pieces.slice(i * 4, i * 4 + 4) as [number, number, number, number];
    let side: 1 | -1 = 1;
    if (path) {
      const at = pathPoint(path, pathNear(path, x, z).s);
      side = -(x - at.x) * Math.cos(at.yaw) + (z - at.z) * Math.sin(at.yaw) < 0 ? -1 : 1;
    }
    return { kind: WAKE_KINDS[kind]!, x, z, yaw, side };
  });
}

/** The round of a route for the boat, close enough for smooth bends. */
export function routeLoop(route: BoatRoute): { x: number; z: number }[] {
  const path = routePath(route.points);
  return Array.from({ length: Math.ceil(path.x.length / 2) }, (_, i) => ({ x: path.x[i * 2]!, z: path.z[i * 2]! }));
}
