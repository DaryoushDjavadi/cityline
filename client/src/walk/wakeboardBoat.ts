/**
 * 0.206: Wakeboard Towboat controller interface, collision-free open-water loop finder,
 * 3D sporty wakeboard towboat (with wakeboard tower & buildAvatarRig driver), and dynamic V-wake mesh/sampler.
 *
 * Cleanly separated from rider/rope physics (wakeboardRide.ts) so future custom player-drawn boat paths
 * or 2-player co-op (Player 1 drives boat, Player 2 wakeboards) plug directly into WakeBoatController.
 */
import * as THREE from "three";
import {
  CELL_SIZE,
  cellCoords,
  cellIndex,
  cellToWorld,
  inBounds,
  isWater,
  worldToCell,
  type CityState,
} from "../../../shared/src/index.ts";
import { buildAvatarRig } from "../render/avatarBuilder.ts";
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
 * Today: AutoLoopBoatController. Later: CustomRouteBoatController or CoopPlayerBoatController.
 */
export interface WakeBoatController {
  readonly state: WakeBoatState;
  step(dt: number, elapsed: number): WakeBoatState;
  setSpeedFactor?(factor: number): void;
  getLoopPoints?(): ReadonlyArray<{ x: number; z: number }>;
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
}

export interface WakeHistoryPoint {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  dist: number;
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
export function findOpenWaterLoop(city: CityState, harborCell: number): { x: number; z: number }[] {
  const w = city.width;
  const h = city.height;
  const clearance = computeWaterClearance(city);

  const harborCoords = harborCell >= 0 && harborCell < w * h
    ? cellCoords(city, harborCell)
    : { x: Math.floor(w * 0.5), y: Math.floor(h * 0.5) };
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
      const distPenalty = dHarbor * 0.95;
      const score = clrScore - distPenalty;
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
    while (scale > 0.28 && !isSafeOpenWater(city, px, pz, 8.5)) {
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
      return isSafeOpenWater(city, sx, sz, 6.0) ? { x: sx, z: sz } : p;
    });
    for (let i = 0; i < count; i += 1) pts[i] = next[i]!;
  }

  return pts;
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

    this.state.x = pos.x;
    this.state.y = WAKE_WATER_Y + bob;
    this.state.z = pos.z;
    this.state.yaw = yaw;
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
}

/**
 * Build a sporty 3D wakeboard towboat with wakeboard tower, swim platform, windshield,
 * board racks, and an elaborated buildAvatarRig driver at the helm (never placeholder humans!).
 */
export function buildWakeboardBoatRig(driverConfig?: AvatarConfig): WakeboardBoatRig {
  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.34, metalness: 0.08 });
  const parkGreenMat = new THREE.MeshStandardMaterial({ color: 0x16382b, roughness: 0.38, metalness: 0.12 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xe2452b, roughness: 0.36, metalness: 0.12 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf2b33d, roughness: 0.32, metalness: 0.35 });
  const teakMat = new THREE.MeshStandardMaterial({ color: 0x9b6b3e, roughness: 0.78, metalness: 0.02 });
  const darkSeatMat = new THREE.MeshStandardMaterial({ color: 0x24332d, roughness: 0.72, metalness: 0.04 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdde5e8, roughness: 0.2, metalness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1b3c4b,
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity: 0.76,
  });

  // Main hull body (+Z is bow/forward, -Z is stern/rear)
  const mainHull = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.78, 4.4), creamMat);
  mainHull.position.set(0, 0.38, -0.1);
  mainHull.castShadow = true;
  mainHull.receiveShadow = true;
  hull.add(mainHull);

  // Lower dark green chine & waterline stripe
  const chine = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.28, 4.35), parkGreenMat);
  chine.position.set(0, 0.14, -0.1);
  hull.add(chine);

  // Signal-red sporty side accent stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.12, 3.85), redMat);
  stripe.position.set(0, 0.56, -0.05);
  hull.add(stripe);

  // Pointed V-bow nose
  const bowGeo = new THREE.ConeGeometry(1.52, 2.15, 4);
  bowGeo.rotateY(Math.PI * 0.25);
  bowGeo.rotateX(Math.PI * 0.5);
  const bow = new THREE.Mesh(bowGeo, creamMat);
  bow.scale.set(1.08, 0.42, 1.0);
  bow.position.set(0, 0.44, 3.02);
  bow.castShadow = true;
  hull.add(bow);

  const bowCap = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.14, 1.45), parkGreenMat);
  bowCap.position.set(0, 0.78, 2.15);
  hull.add(bowCap);

  // Recessed cockpit floor & side gunwales
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.1, 3.1), teakMat);
  floor.position.set(0, 0.46, -0.2);
  hull.add(floor);

  for (const side of [-1, 1] as const) {
    const gunwale = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 3.7), creamMat);
    gunwale.position.set(side * 1.08, 0.86, -0.15);
    hull.add(gunwale);
  }

  // Stern sunpad & teak swim platform
  const sunpad = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.26, 1.15), creamMat);
  sunpad.position.set(0, 0.86, -1.78);
  hull.add(sunpad);

  const swimPlatform = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.1, 0.78), teakMat);
  swimPlatform.position.set(0, 0.22, -2.62);
  hull.add(swimPlatform);

  // Rear bench seat & helm captain seat
  const rearSeat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.34, 0.55), darkSeatMat);
  rearSeat.position.set(0, 0.62, -1.05);
  hull.add(rearSeat);

  const helmSeat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.56), darkSeatMat);
  helmSeat.position.set(0.46, 0.64, 0.22);
  hull.add(helmSeat);

  // Helm dashboard + steering wheel
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.52), parkGreenMat);
  dash.position.set(0.42, 0.92, 0.95);
  hull.add(dash);

  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.03, 8, 18), darkSeatMat);
  wheel.position.set(0.46, 1.08, 0.72);
  wheel.rotation.x = -0.35;
  hull.add(wheel);

  // Wrap-around sporty windshield
  const windshieldFront = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.52, 0.08), glassMat);
  windshieldFront.position.set(0, 1.16, 1.32);
  windshieldFront.rotation.x = -0.46;
  hull.add(windshieldFront);

  for (const side of [-1, 1] as const) {
    const wsSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 1.15), glassMat);
    wsSide.position.set(side * 1.04, 1.12, 0.78);
    wsSide.rotation.z = side * 0.14;
    hull.add(wsSide);
  }

  // Tubular metallic Wakeboard Tower arching over the cockpit
  const towerGroup = new THREE.Group();
  hull.add(towerGroup);
  for (const side of [-1, 1] as const) {
    // Rear slanted leg
    const rearLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 1.72, 10), chromeMat);
    rearLeg.position.set(side * 0.96, 1.66, -0.78);
    rearLeg.rotation.x = 0.28;
    rearLeg.rotation.z = side * 0.12;
    towerGroup.add(rearLeg);

    // Front slanted leg
    const frontLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 1.68, 10), chromeMat);
    frontLeg.position.set(side * 0.98, 1.66, 0.24);
    frontLeg.rotation.x = -0.34;
    frontLeg.rotation.z = side * 0.12;
    towerGroup.add(frontLeg);

    // Tower speaker pod
    const speaker = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 10), parkGreenMat);
    speaker.rotation.x = Math.PI * 0.5;
    speaker.position.set(side * 0.54, 2.34, -0.32);
    towerGroup.add(speaker);

    // Spare wakeboard mounted on side rack
    const spareBoard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 1.25), side > 0 ? redMat : goldMat);
    spareBoard.position.set(side * 1.14, 1.62, -0.32);
    spareBoard.rotation.z = side * 0.18;
    towerGroup.add(spareBoard);
  }

  // Top crossbar + golden tow pylon
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.72, 10), chromeMat);
  topBar.rotation.z = Math.PI * 0.5;
  topBar.position.set(0, 2.42, -0.32);
  towerGroup.add(topBar);

  const towPylon = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.18, 10), goldMat);
  towPylon.position.set(0, 2.52, -0.35);
  towerGroup.add(towPylon);

  // Submerged propeller/jet at stern
  const propeller = new THREE.Group();
  propeller.position.set(0, 0.04, -2.55);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 8), goldMat);
  hub.rotation.x = Math.PI * 0.5;
  propeller.add(hub);
  hull.add(propeller);

  // Elaborated resident character driver at the helm (NEVER placeholder human boxes!)
  const cfg: AvatarConfig = driverConfig ?? {
    ...defaultAvatarForSeed("wake-captain-206"),
    accessory: "sunglasses",
    shirtStyle: "polo",
  };
  const driver = buildAvatarRig(cfg);
  driver.scale.setScalar(0.84);
  driver.position.set(0.46, 0.52, 0.24);
  // Seated driver faces forward (+Z)
  hull.add(driver);

  return { root, hull, propeller, driver };
}

/**
 * Dynamic 3D V-shaped wake trail behind the towboat.
 * Renders two raised foamy V-wake crests and provides exact physics height/crest sampling for the wakeboarder.
 */
export class WakeTrail {
  readonly mesh: THREE.Mesh;
  readonly history: WakeHistoryPoint[] = [];
  private readonly maxSamples = 36;
  private readonly cols = 9; // cross-section vertices from far port (-1) to far starboard (+1)
  private readonly geo: THREE.BufferGeometry;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private totalDist = 0;

  // Normalized lateral profile across the wake: -1..+1, with crests at ±0.62
  private readonly profileU = [-1.0, -0.78, -0.62, -0.38, 0.0, 0.38, 0.62, 0.78, 1.0];

  constructor() {
    const vertCount = this.maxSamples * this.cols;
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const indices: number[] = [];

    for (let r = 0; r < this.maxSamples - 1; r += 1) {
      for (let c = 0; c < this.cols - 1; c += 1) {
        const a = r * this.cols + c;
        const b = a + 1;
        const d = (r + 1) * this.cols + c;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }

    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(positions, 3);
    this.colAttr = new THREE.BufferAttribute(colors, 3);
    this.geo.setAttribute("position", this.posAttr);
    this.geo.setAttribute("color", this.colAttr);
    this.geo.setIndex(indices);

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
  }

  reset(boat: WakeBoatState): void {
    this.history.length = 0;
    this.totalDist = 0;
    const sinY = Math.sin(boat.yaw);
    const cosY = Math.cos(boat.yaw);
    // Pre-seed trailing wake behind the boat so V-wake is immediately visible on frame 1!
    for (let i = 0; i < this.maxSamples; i += 1) {
      const back = 2.4 + i * 1.15;
      this.history.push({
        x: boat.x - sinY * back,
        z: boat.z - cosY * back,
        yaw: boat.yaw,
        speed: boat.speed,
        dist: -back,
      });
    }
    this.rebuildGeometry(0);
  }

  update(boat: WakeBoatState, dt: number, elapsed: number): void {
    const sinY = Math.sin(boat.yaw);
    const cosY = Math.cos(boat.yaw);
    const sternX = boat.x - sinY * 2.4;
    const sternZ = boat.z - cosY * 2.4;

    if (this.history.length === 0) {
      this.reset(boat);
      return;
    }

    const head = this.history[0]!;
    const stepD = Math.hypot(sternX - head.x, sternZ - head.z);
    if (stepD >= 0.85) {
      this.totalDist += stepD;
      this.history.unshift({
        x: sternX,
        z: sternZ,
        yaw: boat.yaw,
        speed: boat.speed,
        dist: this.totalDist,
      });
      if (this.history.length > this.maxSamples) {
        this.history.pop();
      }
    } else {
      head.x = sternX;
      head.z = sternZ;
      head.yaw = boat.yaw;
      head.speed = boat.speed;
    }

    this.rebuildGeometry(elapsed);
    void dt;
  }

  private rebuildGeometry(elapsed: number): void {
    const pos = this.posAttr.array as Float32Array;
    const col = this.colAttr.array as Float32Array;
    const count = this.history.length;
    if (count < 2) return;

    const headDist = this.history[0]!.dist;

    for (let r = 0; r < this.maxSamples; r += 1) {
      const h = this.history[Math.min(r, count - 1)]!;
      const distBehind = Math.max(0, headDist - h.dist);
      // V-wake half-width widens behind the boat stern
      const halfWidth = 1.65 + distBehind * 0.29;
      const fade = Math.max(0, 1 - r / (this.maxSamples - 1));
      const rightX = Math.cos(h.yaw);
      const rightZ = -Math.sin(h.yaw);

      for (let c = 0; c < this.cols; c += 1) {
        const u = this.profileU[c]!;
        const absU = Math.abs(u);
        const idx = (r * this.cols + c) * 3;

        const wx = h.x + rightX * (u * halfWidth);
        const wz = h.z + rightZ * (u * halfWidth);

        // Two prominent V-wake crests at |u| ≈ 0.62, frothy trough in the middle, tapering to 0 at edges
        const crestBell = Math.exp(-Math.pow((absU - 0.62) / 0.19, 2));
        const propWash = Math.exp(-Math.pow(absU / 0.28, 2)) * 0.35;
        const ripple = Math.sin(elapsed * 7.5 - distBehind * 0.9 + c * 0.7) * 0.04;
        const wy = WAKE_WATER_Y + 0.04 + (crestBell * 0.66 + propWash * 0.22 + ripple) * (0.25 + fade * 0.75);

        pos[idx] = wx;
        pos[idx + 1] = wy;
        pos[idx + 2] = wz;

        // Crisp white foam on the V crests & prop wash, bright turquoise in trough
        const foam = Math.min(1, crestBell * 0.95 + propWash * 0.75) * (0.35 + fade * 0.65);
        col[idx] = 0.24 + foam * 0.74;
        col[idx + 1] = 0.64 + foam * 0.34;
        col[idx + 2] = 0.76 + foam * 0.23;
      }
    }

    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
  }

  /**
   * Sample the V-wake height & ramp crest factor at world (wx, wz) for wakeboard physics!
   */
  sampleAt(wx: number, wz: number, boat: WakeBoatState): WakeSample {
    // Transform rider position into boat's local stern frame
    const dx = wx - boat.x;
    const dz = wz - boat.z;
    const sinY = Math.sin(boat.yaw);
    const cosY = Math.cos(boat.yaw);

    // Forward projection along boat heading (negative = behind boat)
    const fwd = dx * sinY + dz * cosY;
    const distBehind = Math.max(0, -fwd - 2.2);
    // Lateral offset (+ = starboard, - = port)
    const lateralOffset = dx * cosY - dz * sinY;

    if (distBehind < 1.5 || distBehind > 44) {
      return { height: 0, crestFactor: 0, lateralOffset, distBehind, crestSide: 0 };
    }

    const halfWidth = 1.65 + distBehind * 0.29;
    const crestOffset = halfWidth * 0.62;
    const absLat = Math.abs(lateralOffset);

    // Gaussian ridge at ±crestOffset
    const distToCrest = Math.abs(absLat - crestOffset);
    const crestFactor = Math.exp(-Math.pow(distToCrest / 1.35, 2));
    const speedScale = Math.min(1.2, Math.max(0.5, boat.speed / 15));
    const height = crestFactor * 0.72 * speedScale;
    const crestSide = crestFactor > 0.35 ? Math.sign(lateralOffset || 1) : 0;

    return { height, crestFactor, lateralOffset, distBehind, crestSide };
  }

  dispose(): void {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
