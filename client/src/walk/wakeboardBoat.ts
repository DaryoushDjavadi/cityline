/**
 * 0.206: Wakeboard Towboat controller interface, collision-free open-water loop finder,
 * 3D sporty wakeboard towboat (with wakeboard tower & buildAvatarRig driver), and dynamic V-wake mesh/sampler.
 *
 * Cleanly separated from rider/rope physics (wakeboardRide.ts) so future custom player-drawn boat paths
 * or 2-player co-op (Player 1 drives boat, Player 2 wakeboards) plug directly into WakeBoatController.
 */
import { rockAt } from "../render/coastPlan.ts";
import * as THREE from "three";
import {
  CELL_SIZE,
  cellCoords,
  cellIndex,
  cellToWorld,
  findSurfSpots,
  inBounds,
  isWater,
  worldToCell,
  type CityState,
  type SurfBreakSpot,
} from "../../../shared/src/index.ts";
import { buildAvatarRig } from "../render/avatarBuilder.ts";
import { poseSitting } from "../render/riderRig.ts";
import { HUE, Yard, type P3 } from "../render/shipyard.ts";
import { BoatCrew } from "./boatCrew.ts";
import { defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";

/** Visible water surface Y matching Cityline's sea plane without z-fighting. */
export const WAKE_WATER_Y = 0.12;

export interface WakeBoatState {
  x: number;
  y: number;
  z: number;
  /** Heading in radians: 0 = +Z forward, +PI/2 = +X. */
  yaw: number;
  /** Forward speed in world units/sec. */
  speed: number;
  /** Angular turn rate in rad/sec. */
  turnRate: number;
  /** Banking roll angle in radians. */
  roll: number;
  /** Bow pitch angle in radians (positive = bow up). */
  pitch: number;
  /** Exact world-space point at the top of the wakeboard tower where the tow rope attaches. */
  towerWorld: THREE.Vector3;
}

/**
 * Pluggable boat steering/path interface.
 * AutoLoopBoatController (computer), PlayerBoatController and RemoteBoatController (wakeboardDrive.ts).
 */
export interface WakeBoatController {
  readonly state: WakeBoatState;
  step(dt: number, elapsed: number): WakeBoatState;
  setSpeedFactor?(factor: number): void;
  getLoopPoints?(): ReadonlyArray<{ x: number; z: number }>;
  /** A human steers: tight turns, so the rider trails behind instead of swinging round at once. */
  readonly freeDrive?: boolean;
}

export interface WakeSample {
  /** Height of the water/wake surface above WAKE_WATER_Y (0 on flat water, up to ~0.72 on V-wake crest). */
  height: number;
  /** 0..1 intensity of hitting a V-wake ramp crest (peaks right on the port/starboard V crests). */
  crestFactor: number;
  /** Signed lateral distance from boat's wake centerline (+ = starboard, - = port). */
  lateralOffset: number;
  /** Distance behind boat stern along the wake trail. */
  distBehind: number;
  /** Local outward slope normal sign (-1 left crest, +1 right crest, 0 flat). */
  crestSide: number;
  /** Distance of the lip from the centre line, and its height right here. */
  crestOffset: number;
  crestHeight: number;
}

export interface WakeHistoryPoint {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  dist: number;
}

/** No boat course through the places where waves break. */
export function clearOfSurf(spots: readonly SurfBreakSpot[], x: number, z: number, room = 0): boolean {
  for (const s of spots) {
    const dx = x - s.originX;
    const dz = z - s.originZ;
    const along = Math.abs(dx * s.alongDirX + dz * s.alongDirZ);
    const depth = Math.abs(dx * s.shoreDirX + dz * s.shoreDirZ);
    if (along < s.zoneLength * 0.62 + room && depth < s.zoneDepth * 0.75 + room) return false;
  }
  return true;
}

/** Check whether a world point lies safely on open water with margin away from land/docks. */
export function isSafeOpenWater(city: CityState, wx: number, wz: number, marginWorld = 3.5): boolean {
  const checks = [
    [0, 0],
    [marginWorld, 0],
    [-marginWorld, 0],
    [0, marginWorld],
    [0, -marginWorld],
  ] as const;
  for (const [dx, dz] of checks) {
    const c = worldToCell(city, wx + dx, wz + dz);
    if (!c || !inBounds(city, c.x, c.y)) return false;
    if (!isWater(city, cellIndex(city, c.x, c.y))) return false;
  }
  if (rockAt(city, wx, wz, marginWorld)) return false;
  return true;
}

/**
 * Compute Manhattan/Chebyshev clearance (in tiles) from every water cell to the nearest land or map border.
 * Fast multi-source BFS over city grid.
 */
function computeWaterClearance(city: CityState): Int16Array {
  const w = city.width;
  const h = city.height;
  const n = w * h;
  const dist = new Int16Array(n);
  dist.fill(-1);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = y * w + x;
      const onBorder = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      if (!isWater(city, idx) || onBorder) {
        dist[idx] = isWater(city, idx) ? 1 : 0;
        queue[tail++] = idx;
      }
    }
  }

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;
  while (head < tail) {
    const cur = queue[head++]!;
    const cx = cur % w;
    const cy = (cur - cx) / w;
    const nextD = dist[cur]! + 1;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (dist[ni] === -1) {
        dist[ni] = nextD;
        queue[tail++] = ni;
      }
    }
  }
  return dist;
}

/**
 * Find a smooth, collision-free open-water oval/loop near the selected Harbor.
 * Gracefully falls back to the largest open sea basin if the harbor is in a tight cove.
 */
export function findOpenWaterLoop(city: CityState, harborCell: number, near?: { x: number; z: number }): { x: number; z: number }[] {
  const w = city.width;
  const h = city.height;
  const clearance = computeWaterClearance(city);
  const surf = findSurfSpots(city);

  // Picked right in the break: a course out through the waves and back in again
  const waves = near ? surf.find((spot) => !clearOfSurf([spot], near.x, near.z, 25)) : undefined;
  if (waves) return surfLoop(city, waves);

  // Either next to the harbour or around the place the player picked on the water
  const picked = near ? {
    x: Math.max(2, Math.min(w - 3, Math.round(near.x / CELL_SIZE + w * 0.5 - 0.5))),
    y: Math.max(2, Math.min(h - 3, Math.round(near.z / CELL_SIZE + h * 0.5 - 0.5))),
  } : null;
  const harborCoords = picked ?? (harborCell >= 0 && harborCell < w * h
    ? cellCoords(city, harborCell)
    : { x: Math.floor(w * 0.5), y: Math.floor(h * 0.5) });
  const harborWorld = cellToWorld(city, harborCoords.x, harborCoords.y);

  // Pick the best center cell: high water clearance while staying reasonably close to the harbor.
  let bestIdx = -1;
  let bestScore = -1e9;
  let maxClearanceIdx = -1;
  let maxClearance = 0;

  for (let y = 2; y < h - 2; y += 1) {
    for (let x = 2; x < w - 2; x += 1) {
      const idx = y * w + x;
      const clr = clearance[idx]!;
      if (clr <= 1) continue;
      if (clr > maxClearance) {
        maxClearance = clr;
        maxClearanceIdx = idx;
      }
      const dHarbor = Math.hypot(x - harborCoords.x, y - harborCoords.y);
      // Prefer basins with >= 5 tiles clearance near the harbor
      const clrScore = Math.min(clr, 11) * 5.2;
      const distPenalty = dHarbor * (picked ? 3 : 0.95);
      const at = cellToWorld(city, x, y);
      const score = clrScore - distPenalty - (clearOfSurf(surf, at.x, at.z, 30) ? 0 : 60);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    }
  }

  // Fallback to deepest open water if local best had very low clearance
  if (bestIdx < 0 || (clearance[bestIdx]! < 4 && maxClearanceIdx >= 0 && maxClearance >= 4)) {
    bestIdx = maxClearanceIdx;
  }

  const centerCoords = bestIdx >= 0 ? cellCoords(city, bestIdx) : harborCoords;
  const centerWorld = cellToWorld(city, centerCoords.x, centerCoords.y);
  const centerClr = bestIdx >= 0 ? clearance[bestIdx]! : 4;

  // Determine ideal major/minor oval axes based on available clearance
  const baseRadius = Math.max(24, Math.min(72, (centerClr - 1.8) * CELL_SIZE));
  const rxBase = baseRadius * 1.28;
  const rzBase = baseRadius * 0.88;

  // Try several orientations and shrink points gently toward center if any point approaches land
  const toHarborAngle = Math.atan2(harborWorld.z - centerWorld.z, harborWorld.x - centerWorld.x);
  const rot = toHarborAngle + Math.PI * 0.5;
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);

  const count = 16;
  const pts: { x: number; z: number }[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = (i / count) * Math.PI * 2;
    const lx = Math.cos(t) * rxBase;
    const lz = Math.sin(t) * rzBase;
    const dx = lx * cosR - lz * sinR;
    const dz = lx * sinR + lz * cosR;

    // Pull inward along ray from center until safely on open water
    let scale = 1.0;
    let px = centerWorld.x + dx;
    let pz = centerWorld.z + dz;
    while (scale > 0.28 && (!isSafeOpenWater(city, px, pz, 8.5) || !clearOfSurf(surf, px, pz))) {
      scale -= 0.08;
      px = centerWorld.x + dx * scale;
      pz = centerWorld.z + dz * scale;
    }
    pts.push({ x: px, z: pz });
  }

  // Laplacian smooth pass (2 iterations) so turns are silky smooth for wakeboarding
  for (let pass = 0; pass < 2; pass += 1) {
    const next = pts.map((p, i) => {
      const prev = pts[(i - 1 + count) % count]!;
      const nxt = pts[(i + 1) % count]!;
      const sx = p.x * 0.5 + (prev.x + nxt.x) * 0.25;
      const sz = p.z * 0.5 + (prev.z + nxt.z) * 0.25;
      return isSafeOpenWater(city, sx, sz, 6.0) && clearOfSurf(surf, sx, sz) ? { x: sx, z: sz } : p;
    });
    for (let i = 0; i < count; i += 1) pts[i] = next[i]!;
  }

  return pts;
}

/** Long oval across the break: straight at the waves on the way out, along with them on the way in. */
function surfLoop(city: CityState, spot: SurfBreakSpot): { x: number; z: number }[] {
  const cx = spot.originX - spot.shoreDirX * spot.zoneDepth * 0.25;
  const cz = spot.originZ - spot.shoreDirZ * spot.zoneDepth * 0.25;
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i < 16; i += 1) {
    const t = (i / 16) * Math.PI * 2;
    const toSea = Math.cos(t) * Math.max(46, spot.zoneDepth * 0.95);
    const along = Math.sin(t) * Math.max(30, spot.zoneLength * 0.42);
    const dx = -spot.shoreDirX * toSea + spot.alongDirX * along;
    const dz = -spot.shoreDirZ * toSea + spot.alongDirZ * along;
    let scale = 1;
    while (scale > 0.2 && !isSafeOpenWater(city, cx + dx * scale, cz + dz * scale, 8.5)) scale -= 0.06;
    out.push({ x: cx + dx * scale, z: cz + dz * scale });
  }
  for (let pass = 0; pass < 2; pass += 1) {
    const next = out.map((p, i) => {
      const a = out[(i + 15) % 16]!;
      const b = out[(i + 1) % 16]!;
      const s = { x: p.x * 0.5 + (a.x + b.x) * 0.25, z: p.z * 0.5 + (a.z + b.z) * 0.25 };
      return isSafeOpenWater(city, s.x, s.z, 6) ? s : p;
    });
    out.splice(0, 16, ...next);
  }
  return out;
}

/** Smooth closed Catmull-Rom spline boat driver on an automatic collision-free open-water loop. */
export class AutoLoopBoatController implements WakeBoatController {
  readonly state: WakeBoatState;
  private readonly curve: THREE.CatmullRomCurve3;
  private readonly loopPts: { x: number; z: number }[];
  private readonly totalLength: number;
  private arcDist = 0;
  private readonly baseSpeed: number;
  private speedFactor = 1.0;
  private prevYaw = 0;
  /** Offset to the loop after taking over from a player; fades out. */
  private offX = 0;
  private offZ = 0;
  private offYaw = 0;

  constructor(loopPoints: { x: number; z: number }[], baseSpeed = 16.5) {
    this.loopPts = loopPoints;
    this.baseSpeed = baseSpeed;
    const vecs = loopPoints.map((p) => new THREE.Vector3(p.x, WAKE_WATER_Y, p.z));
    this.curve = new THREE.CatmullRomCurve3(vecs, true, "centripetal", 0.5);
    this.totalLength = Math.max(40, this.curve.getLength());

    const p0 = this.curve.getPointAt(0);
    const t0 = this.curve.getTangentAt(0);
    const yaw0 = Math.atan2(t0.x, t0.z);
    this.prevYaw = yaw0;

    this.state = {
      x: p0.x,
      y: WAKE_WATER_Y,
      z: p0.z,
      yaw: yaw0,
      speed: baseSpeed,
      turnRate: 0,
      roll: 0,
      pitch: 0.04,
      towerWorld: new THREE.Vector3(p0.x, WAKE_WATER_Y + 2.45, p0.z),
    };
    this.updateTowerWorld();
  }

  setSpeedFactor(factor: number): void {
    this.speedFactor = Math.max(0.7, Math.min(1.32, factor));
  }

  /** Take over a moving boat without a jump: join the loop at the nearest point. */
  takeOver(from: { x: number; z: number; yaw: number; speed: number }): void {
    let best = Infinity;
    for (let i = 0; i < 120; i += 1) {
      const p = this.curve.getPointAt(i / 120);
      const d = Math.hypot(p.x - from.x, p.z - from.z);
      if (d < best) {
        best = d;
        this.arcDist = (i / 120) * this.totalLength;
      }
    }
    const u = this.arcDist / this.totalLength;
    const p = this.curve.getPointAt(u);
    const t = this.curve.getTangentAt(u);
    this.prevYaw = Math.atan2(t.x, t.z);
    this.offX = from.x - p.x;
    this.offZ = from.z - p.z;
    this.offYaw = Math.atan2(Math.sin(from.yaw - this.prevYaw), Math.cos(from.yaw - this.prevYaw));
    this.state.speed = from.speed;
    this.state.x = from.x;
    this.state.z = from.z;
    this.state.yaw = from.yaw;
    this.updateTowerWorld();
  }

  getLoopPoints(): ReadonlyArray<{ x: number; z: number }> {
    return this.loopPts;
  }

  step(dt: number, elapsed: number): WakeBoatState {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    const targetSpeed = this.baseSpeed * this.speedFactor;
    this.state.speed += (targetSpeed - this.state.speed) * Math.min(1, clampedDt * 3.5);

    this.arcDist = (this.arcDist + this.state.speed * clampedDt) % this.totalLength;
    const u = this.arcDist / this.totalLength;
    const pos = this.curve.getPointAt(u);
    const tan = this.curve.getTangentAt(u);
    const yaw = Math.atan2(tan.x, tan.z);

    let dYaw = yaw - this.prevYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    this.prevYaw = yaw;

    const rawTurnRate = dYaw / clampedDt;
    this.state.turnRate += (rawTurnRate - this.state.turnRate) * Math.min(1, clampedDt * 6);

    const bob = Math.sin(elapsed * 3.1) * 0.05 + Math.cos(elapsed * 1.9) * 0.03;
    const targetRoll = Math.max(-0.22, Math.min(0.22, -this.state.turnRate * 0.42));
    const targetPitch = 0.035 + (this.state.speed / this.baseSpeed) * 0.025 + Math.sin(elapsed * 2.6) * 0.015;

    const fade = Math.exp(-clampedDt * 0.7);
    this.offX *= fade;
    this.offZ *= fade;
    this.offYaw *= fade;
    this.state.x = pos.x + this.offX;
    this.state.y = WAKE_WATER_Y + bob;
    this.state.z = pos.z + this.offZ;
    this.state.yaw = yaw + this.offYaw;
    this.state.roll += (targetRoll - this.state.roll) * Math.min(1, clampedDt * 5);
    this.state.pitch += (targetPitch - this.state.pitch) * Math.min(1, clampedDt * 5);

    this.updateTowerWorld();
    return this.state;
  }

  private updateTowerWorld(): void {
    // Tower tow pylon sits slightly behind center (local z = -0.35) and y = 2.48 above waterline
    const localZ = -0.35;
    const sinY = Math.sin(this.state.yaw);
    const cosY = Math.cos(this.state.yaw);
    this.state.towerWorld.set(
      this.state.x + sinY * localZ,
      this.state.y + 2.48,
      this.state.z + cosY * localZ,
    );
  }
}

export interface WakeboardBoatRig {
  root: THREE.Group;
  hull: THREE.Group;
  propeller: THREE.Object3D;
  driver: THREE.Group;
  crew: BoatCrew;
}

/** Rot-weißer Wimpel am Turm. */
function flagOn(y: Yard, at: P3): void {
  y.bar(at, [at[0], at[1] + 0.5, at[2]], 0.014, HUE.steel);
  const [x, top, z] = [at[0], at[1] + 0.5, at[2]];
  for (const flip of [false, true]) {
    const a: P3 = [x, top, z];
    const b: P3 = [x, top - 0.2, z];
    const c: P3 = [x, top - 0.1, z - 0.42];
    if (flip) y.tri(b, a, c, HUE.brick);
    else y.tri(a, b, c, HUE.brick);
  }
}

/**
 * Build a sporty 3D wakeboard towboat with wakeboard tower, swim platform, windshield,
 * board racks, and an elaborated buildAvatarRig driver at the helm (never placeholder humans!).
 */
export function buildWakeboardBoatRig(driverConfig?: AvatarConfig): WakeboardBoatRig {
  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  const y = new Yard();
  const lines = y.hull({
    stern: -2.1, bow: 4.05, beam: 2.44, keel: -0.22, bands: [[0.2, HUE.cream], [0.27, HUE.yellow]], side: HUE.brick, edge: 0.82, rise: 0.12, riseStern: 0,
    transom: 0.9, shoulder: 0.5, full: 2.1, rake: 0.95, floor: 0.6, rail: HUE.cream, deck: 0.5, planks: [HUE.wood, 0xd6a066], plankCount: 10, wall: 0.17, stations: 13,
  });
  // Cremefarbener Pfeil auf der Bordwand
  for (const side of [-1, 1] as const) {
    const swoosh = [-1.9, -1.2, -0.4, 0.5, 1.4, 2.2].map((z, i) => [lines.sideAt(z, side, 0.4 + i * 0.045, 0.012), lines.sideAt(z, side, 0.56 + i * 0.022, 0.012)] as const);
    for (let i = 0; i < swoosh.length - 1; i += 1) {
      const [a, b, c, d] = [swoosh[i]![0], swoosh[i]![1], swoosh[i + 1]![1], swoosh[i + 1]![0]].map((p): P3 => [p.x, p.y, p.z]) as [P3, P3, P3, P3];
      if (side > 0) y.quad(a, b, c, d, HUE.cream);
      else y.quad(b, a, d, c, HUE.cream);
    }
  }

  // Vorschiff: cremefarbenes Deck mit rotem Streifen, Luke, Bugreling
  const deckZ = [1.42, 1.9, 2.4, 2.9, 3.4, 3.8, 4.0];
  for (let i = 0; i < deckZ.length - 1; i += 1) {
    const [za, zb] = [deckZ[i]!, deckZ[i + 1]!];
    const [a, b] = [lines.edgeAt(za, 1, 0.12), lines.edgeAt(zb, 1, 0.12)];
    const cuts = [-1, -0.3, 0.3, 1];
    for (let k = 0; k < 3; k += 1) {
      const lift = (v: number): number => 0.03 + 0.07 * (1 - v * v);
      y.quad([cuts[k]! * a.x, a.y + lift(cuts[k]!), za], [cuts[k]! * b.x, b.y + lift(cuts[k]!), zb], [cuts[k + 1]! * b.x, b.y + lift(cuts[k + 1]!), zb], [cuts[k + 1]! * a.x, a.y + lift(cuts[k + 1]!), za], k === 1 ? HUE.brick : HUE.cream);
    }
  }
  y.quad([1.05, 0.5, 1.42], [-1.05, 0.5, 1.42], [-1.05, 0.9, 1.42], [1.05, 0.9, 1.42], HUE.cream);
  y.block([0, 0.93, 2.3], [0.5, 0.06, 0.5], HUE.white, 0.03).box([0, 1.0, 2.3], [0.38, 0.02, 0.38], HUE.glass);
  for (const side of [-1, 1] as const) y.railing([2.5, 3.0, 3.5, 3.85].map((z) => lines.edgeAt(z, side, 0.08)), 0.16, HUE.steel, 0.018, 1);

  // Liegefläche am Heck; die Zuschauer sitzen darauf, Füße auf der Badeplattform
  y.block([0, 0.5, -1.74], [1.98, 0.36, 0.8], HUE.cream, 0.06);
  for (const x of [-0.66, 0, 0.66]) y.block([x, 0.84, -1.74], [0.64, 0.11, 0.78], x === 0 ? HUE.cream : HUE.teal, 0.05);
  for (let i = 0; i < 5; i += 1) y.box([0, 0.47, -2.2 - i * 0.16], [2.06 - i * 0.05, 0.07, 0.15], i % 2 ? 0xd6a066 : HUE.wood);
  for (const side of [-1, 1] as const) y.bar([side * 0.7, 0.44, -2.12], [side * 0.7, 0.44, -2.88], 0.04, HUE.steel, 5).bar([side * 0.92, 0.3, -2.1], [side * 0.92, 0.44, -2.6], 0.03, HUE.steel);

  // Rückbank, Fahrersitz, Sitz des Beifahrers
  y.block([0, 0.5, -1.06], [1.9, 0.26, 0.52], HUE.cream, 0.05, HUE.teal).block([0, 0.74, -1.28], [1.9, 0.3, 0.14], HUE.teal, 0.05, HUE.cream);
  y.block([0.46, 0.5, 0.18], [0.58, 0.3, 0.52], HUE.cream, 0.05, HUE.teal).block([0.46, 0.76, -0.1], [0.58, 0.44, 0.13], HUE.teal, 0.05, HUE.cream);
  y.block([-0.62, 0.5, 0.62], [0.6, 0.28, 1.1], HUE.cream, 0.05, HUE.teal);
  // Kühlbox und eingerolltes Seil
  y.block([-0.66, 0.5, -0.42], [0.4, 0.26, 0.3], HUE.teal, 0.03, HUE.white).box([-0.66, 0.8, -0.42], [0.16, 0.05, 0.03], HUE.plum);
  y.geo(new THREE.TorusGeometry(0.15, 0.04, 5, 10), HUE.rope, [0.1, 0.54, -0.55], [Math.PI / 2, 0, 0]);

  // Armaturenbrett, Lenkrad, Instrumente
  y.block([0.46, 0.5, 1.12], [0.94, 0.52, 0.52], HUE.cream, 0.08, HUE.plum);
  for (const x of [0.3, 0.46, 0.62]) y.cyl([x, 1.0, 0.89], 0.055, 0.03, HUE.white, [Math.PI / 2 - 0.5, 0, 0], 8);
  y.geo(new THREE.TorusGeometry(0.18, 0.026, 6, 14), HUE.plumDark, [0.46, 1.08, 0.72], [-0.35, 0, 0]).bar([0.46, 1.08, 0.72], [0.46, 0.98, 0.9], 0.03, HUE.plum).bar([0.29, 1.08, 0.72], [0.63, 1.08, 0.72], 0.018, HUE.steel);

  // Turm mit Lautsprechern und zwei Brettern im Halter
  for (const side of [-1, 1] as const) {
    y.bar([side * 1.06, 0.86, -0.98], [side * 0.74, 2.42, -0.46], 0.05, HUE.steel, 7).bar([side * 1.08, 0.86, 0.5], [side * 0.74, 2.42, -0.18], 0.05, HUE.steel, 7);
    y.bar([side * 0.74, 2.42, -0.5], [side * 0.74, 2.42, -0.14], 0.055, HUE.steel, 7).bar([side * 0.9, 1.66, -0.7], [side * 0.92, 1.66, 0.14], 0.03, HUE.steel, 5);
    y.cyl([side * 0.42, 2.28, -0.32], 0.12, 0.24, HUE.plum, [Math.PI / 2, 0, 0], 9).cyl([side * 0.42, 2.28, -0.448], 0.085, 0.02, HUE.yellow, [Math.PI / 2, 0, 0], 9);
    const color = side > 0 ? HUE.yellow : HUE.teal;
    const deck = new THREE.CapsuleGeometry(0.19, 1.02, 3, 10).scale(1, 1, 0.12);
    y.geo(deck, color, [side * 1.13, 1.66, -0.3], [Math.PI / 2, 0, side * (Math.PI / 2 - 0.2)]);
    for (const z of [-0.52, -0.08]) y.box([side * 1.18, 1.67, z], [0.05, 0.24, 0.12], HUE.plum, [0, 0, side * -0.2]);
  }
  y.bar([-0.76, 2.42, -0.32], [0.76, 2.42, -0.32], 0.055, HUE.steel, 7).cyl([0, 2.52, -0.35], 0.06, 0.2, HUE.yellow, undefined, 8, 0.04).ball([0, 2.63, -0.35], 0.05, HUE.brick);
  flagOn(y, [0.74, 2.42, -0.5]);

  const shell = new THREE.Mesh(y.done(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.04 }));
  shell.castShadow = true;
  shell.receiveShadow = true;
  hull.add(shell);

  // Windschutzscheibe: drei schräge Felder mit hellem Rahmen
  const glass = new Yard();
  const frame = new Yard();
  const low: P3[] = [[-1.0, 0.92, 0.42], [-0.92, 0.94, 1.36], [0, 0.97, 1.6], [0.92, 0.94, 1.36], [1.0, 0.92, 0.42]];
  const high: P3[] = [[-0.94, 1.18, 0.3], [-0.78, 1.42, 1.02], [0, 1.46, 1.2], [0.78, 1.42, 1.02], [0.94, 1.18, 0.3]];
  for (let i = 0; i < 4; i += 1) {
    glass.quad(low[i]!, low[i + 1]!, high[i + 1]!, high[i]!, HUE.glass).quad(low[i + 1]!, low[i]!, high[i]!, high[i + 1]!, HUE.glass);
    frame.bar(high[i]!, high[i + 1]!, 0.024, HUE.steel).bar(low[i]!, low[i + 1]!, 0.03, HUE.cream).bar(low[i]!, high[i]!, 0.022, HUE.steel);
  }
  frame.bar(low[4]!, high[4]!, 0.022, HUE.steel);
  hull.add(new THREE.Mesh(frame.done(), shell.material));
  const pane = new THREE.Mesh(glass.done(), new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.45, depthWrite: false }));
  pane.renderOrder = 2;
  hull.add(pane);

  // Submerged propeller/jet at stern
  const propeller = new THREE.Group();
  propeller.position.set(0, 0.04, -2.55);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 8), new THREE.MeshStandardMaterial({ color: HUE.yellow, roughness: 0.4, metalness: 0.3 }));
  hub.rotation.x = Math.PI * 0.5;
  propeller.add(hub);
  hull.add(propeller);

  // Elaborated resident character driver at the helm (NEVER placeholder human boxes!)
  const cfg: AvatarConfig = driverConfig ?? {
    ...defaultAvatarForSeed("wake-captain-206"),
    accessory: "sunglasses",
    shirtStyle: "polo",
  };
  const driver = buildAvatarRig(cfg, { articulated: true, detail: 0.6 });
  driver.scale.setScalar(0.84);
  driver.position.set(0.46, 0.37, 0.2);
  poseSitting(driver, { foot: [0.13, 0.16, 0.36], hand: [0.17, 0.92, 0.56], bend: 0.1 });
  // Seated driver faces forward (+Z)
  hull.add(driver);

  const crew = new BoatCrew();
  hull.add(crew.group);

  return { root, hull, propeller, driver, crew };
}
