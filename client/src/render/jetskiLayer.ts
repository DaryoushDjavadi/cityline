/**
 * Jetski riders: some cruise around the island, some play at the surf breaks and jump over the waves.
 * Only riders near the camera move, and nothing here looks at the whole map after `sync`.
 */
import * as THREE from "three";
import { cellToWorld, oceanMask, type CityState } from "../../../shared/src/index.ts";
import { softDotTexture } from "./softDot.ts";
import { JETSKI_LOOKS, jetskiShape } from "./jetskiModel.ts";
import { PointPool, SURF_WATER_Y, type SurfWaveSim, type SurfWavesLayer } from "./surfWaves.ts";

/** Riders further away than this rest. */
const NEAR = 620;
const SCALE = 1.12;
const GRAVITY = 9.8;
const TRAIL = 26;
const TRAIL_GAP = 1.25;
const TOUR_POINTS = 40;
/** Distance of the tour from the outermost beach. */
const TOUR_OFF = 42;

export interface JetskiSpot {
  x: number;
  z: number;
}

interface Jetski {
  /** Break this rider plays at, null = on tour around the island. */
  sim: SurfWaveSim | null;
  look: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vy: number;
  speed: number;
  pace: number;
  lean: number;
  pitch: number;
  air: boolean;
  /** Next point of the route. */
  step: number;
  way: 1 | -1;
  phase: number;
  trail: Float32Array;
  trailCount: number;
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** Closed way around the island over open water. */
export function jetskiTour(city: CityState): JetskiSpot[] {
  const ocean = oceanMask(city);
  const { width: w, height: h } = city;
  const a = cellToWorld(city, 0, 0);
  const size = cellToWorld(city, 1, 0).x - a.x;
  /** Beyond the map there is only sea. */
  const sea = (x: number, z: number): boolean => {
    const cx = Math.round((x - a.x) / size);
    const cy = Math.round((z - a.z) / size);
    return cx < 0 || cy < 0 || cx >= w || cy >= h || ocean[cy * w + cx] === 1;
  };
  const far = Math.hypot(w, h) * size * 0.5;
  const reach = Array.from({ length: TOUR_POINTS }, (_, i) => {
    const angle = (i / TOUR_POINTS) * Math.PI * 2;
    let r = far;
    while (r > 60 && sea(Math.sin(angle) * r, Math.cos(angle) * r)) r -= size * 0.5;
    return r + TOUR_OFF;
  });
  // A cape pushes the neighbours out too, so the straight lines between the points stay on the water
  for (let pass = 0; pass < 3; pass += 1) {
    const old = reach.slice();
    for (let i = 0; i < TOUR_POINTS; i += 1) {
      const side = Math.max(old[(i + 1) % TOUR_POINTS]!, old[(i + TOUR_POINTS - 1) % TOUR_POINTS]!);
      reach[i] = Math.max(old[i]!, side * 0.94);
    }
  }
  const at = (i: number): JetskiSpot => {
    const k = i % TOUR_POINTS;
    const angle = (k / TOUR_POINTS) * Math.PI * 2;
    return { x: Math.sin(angle) * reach[k]!, z: Math.cos(angle) * reach[k]! };
  };
  for (let i = 0; i < TOUR_POINTS * 6; i += 1) {
    const from = at(i);
    const to = at(i + 1);
    let free = true;
    for (let t = 0; t <= 1 && free; t += 0.1) free = sea(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t);
    if (free) continue;
    reach[i % TOUR_POINTS]! += size * 2;
    reach[(i + 1) % TOUR_POINTS]! += size * 2;
  }
  return Array.from({ length: TOUR_POINTS }, (_, i) => at(i));
}

export class JetskiLayer {
  readonly group = new THREE.Group();
  readonly riders: Jetski[] = [];
  /** A player in the water: riders keep away from here. */
  avoid: JetskiSpot | null = null;
  /** Surfers and their boats. */
  others: readonly JetskiSpot[] = [];
  private tour: JetskiSpot[] = [];
  private key = "";
  private shore = "";
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  private readonly spray = new PointPool(420, 0.42, 0.75, 8.5, 0.6);
  private readonly foam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly foamPos: Float32Array;
  private readonly foamCol: Float32Array;
  private readonly dummy = new THREE.Object3D();
  private readonly frustum = new THREE.Frustum();
  private readonly viewProj = new THREE.Matrix4();
  private readonly ball = new THREE.Sphere(new THREE.Vector3(), 6);
  private time = 0;
  private static readonly MAX = 12;

  constructor() {
    this.group.name = "jetskis";
    const max = JetskiLayer.MAX;
    this.foamPos = new Float32Array(max * TRAIL * 2 * 3);
    this.foamCol = new Float32Array(max * TRAIL * 2 * 4).fill(1);
    const uv = new Float32Array(max * TRAIL * 2 * 2);
    const index: number[] = [];
    for (let r = 0; r < max; r += 1) {
      for (let i = 0; i < TRAIL; i += 1) {
        const v = (r * TRAIL + i) * 2;
        uv.set([0, 0.5, 1, 0.5], v * 2);
        if (i < TRAIL - 1) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.foamPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("color", new THREE.BufferAttribute(this.foamCol, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    this.foam = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: softDotTexture(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.foam.frustumCulled = false;
    this.foam.renderOrder = 5;
    this.group.add(this.foam, this.spray.points);
  }

  /** Who is out there: more people in town, more riders. */
  sync(city: CityState, surf: SurfWavesLayer, people: number): void {
    const shore = `${city.gen?.seed ?? 0}:${city.width}x${city.height}`;
    const breaks = surf.sims.filter((sim) => !sim.calm);
    const touring = people < 20 ? 0 : Math.min(4, 1 + Math.floor(people / 350));
    const key = `${shore}|${touring}|${people < 20 ? 1 : 2}|${breaks.map((sim) => Math.round(sim.spot.originX)).join()}`;
    if (key === this.key && breaks.every((sim) => this.riders.some((r) => r.sim === sim))) return;
    this.key = key;
    if (shore !== this.shore) this.tour = jetskiTour(city);
    this.shore = shore;
    this.riders.length = 0;
    const add = (sim: SurfWaveSim | null, x: number, z: number, step: number, way: 1 | -1): void => {
      if (this.riders.length >= JetskiLayer.MAX) return;
      const n = this.riders.length;
      this.riders.push({ sim, look: n % JETSKI_LOOKS, x, y: SURF_WATER_Y, z, yaw: 0, vy: 0, speed: 0, pace: sim ? 11 + (n % 3) : 13 + (n % 4) * 1.4, lean: 0, pitch: 0, air: false, step, way, phase: n * 2.1, trail: new Float32Array(TRAIL * 2), trailCount: 0 });
    };
    for (let i = 0; i < touring; i += 1) {
      const step = Math.floor((i * TOUR_POINTS) / touring);
      const p = this.tour[step]!;
      // The second of a pair follows the first, so some ride together
      add(null, p.x, p.z, step, i % 3 === 2 ? -1 : 1);
    }
    for (const sim of breaks) {
      for (let i = 0; i < (people < 20 ? 1 : 2); i += 1) {
        const p = this.playSpot(sim, i * 4);
        add(sim, p.x, p.z, i * 4 + 1, 1);
      }
    }
    for (let look = 0; look < JETSKI_LOOKS; look += 1) {
      if (this.meshes[look] || !this.riders.some((r) => r.look === look)) continue;
      const mesh = new THREE.InstancedMesh(jetskiShape(look), this.material, Math.ceil(JetskiLayer.MAX / JETSKI_LOOKS));
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.count = 0;
      this.meshes[look] = mesh;
      this.group.add(mesh);
    }
  }

  guests(into: THREE.InstancedMesh[]): void {
    for (const mesh of this.meshes) if (mesh) into.push(mesh);
  }

  /** Eight points of a loop at a break: in over the shoulder with a wave, back out against the next ones. */
  private playSpot(sim: SurfWaveSim, step: number): JetskiSpot {
    const { zoneLength: l, zoneDepth: d, peelDir } = sim.spot;
    const [a, b] = ([[0.3, -0.5], [0.12, -0.62], [-0.06, -0.5], [0.1, -0.2], [0.2, 0.12], [0.34, 0.2], [0.46, 0], [0.42, -0.3]] as const)[((step % 8) + 8) % 8]!;
    return sim.localToWorld(l * a * peelDir, d * b);
  }

  private target(r: Jetski): JetskiSpot {
    return r.sim ? this.playSpot(r.sim, r.step) : this.tour[((r.step % TOUR_POINTS) + TOUR_POINTS) % TOUR_POINTS]!;
  }

  update(dt: number, surf: SurfWavesLayer, boats: readonly JetskiSpot[], night: number, camera?: THREE.Camera): void {
    const show = this.riders.length > 0 && night < 0.6;
    this.group.visible = show;
    if (!show || !camera) return;
    this.time += dt;
    this.frustum.setFromProjectionMatrix(this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const counts = new Array<number>(JETSKI_LOOKS).fill(0);
    let trails = 0;
    for (const r of this.riders) {
      const away = Math.hypot(r.x - camera.position.x, r.y - camera.position.y, r.z - camera.position.z);
      if (away > NEAR) continue;
      if (dt > 0) this.drive(r, Math.min(dt, 0.05), surf, boats, away);
      this.ball.center.set(r.x, r.y, r.z);
      if (this.frustum.intersectsSphere(this.ball)) {
        const o = this.dummy;
        o.position.set(r.x, r.y, r.z);
        o.rotation.set(r.pitch, r.yaw, r.lean, "YXZ");
        o.scale.setScalar(SCALE);
        o.updateMatrix();
        this.meshes[r.look]!.setMatrixAt(counts[r.look]!, o.matrix);
        counts[r.look]! += 1;
      }
      this.layFoam(r, trails, surf);
      trails += 1;
    }
    this.meshes.forEach((mesh, look) => {
      mesh.count = counts[look]!;
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    });
    this.foam.visible = trails > 0;
    this.foam.geometry.setDrawRange(0, trails * (TRAIL - 1) * 6);
    if (trails > 0) {
      this.foam.geometry.getAttribute("position").needsUpdate = true;
      this.foam.geometry.getAttribute("color").needsUpdate = true;
    }
    this.foam.material.color.setScalar(1 - night * 0.6);
    this.spray.mat.color.setScalar(1 - night * 0.6);
    if (dt > 0) this.spray.update(dt);
  }

  private water(r: Jetski, x: number, z: number, surf: SurfWavesLayer): number {
    if (r.sim) return r.sim.heightAt(x, z);
    return SURF_WATER_Y + surf.liftAt(x, z) + 0.05 * Math.sin(x * 0.11 + this.time * 1.4) + 0.04 * Math.cos(z * 0.13 - this.time);
  }

  private drive(r: Jetski, dt: number, surf: SurfWavesLayer, boats: readonly JetskiSpot[], away: number): void {
    const goal = this.target(r);
    let dx = goal.x - r.x;
    let dz = goal.z - r.z;
    const left = Math.hypot(dx, dz);
    if (left < (r.sim ? 9 : 26)) r.step += r.way;
    dx /= Math.max(1, left);
    dz /= Math.max(1, left);
    // Give way to boats, to each other and most of all to a player in the water
    const keep = (x: number, z: number, room: number, push: number): void => {
      const ax = r.x - x;
      const az = r.z - z;
      const d = Math.hypot(ax, az);
      if (d > room || d < 0.01) return;
      const k = ((room - d) / room) * push;
      dx += (ax / d) * k;
      dz += (az / d) * k;
    };
    for (const boat of boats) keep(boat.x, boat.z, 24, 2.4);
    for (const other of this.riders) if (other !== r) keep(other.x, other.z, 9, 1.6);
    for (const other of this.others) keep(other.x, other.z, 17, 4);
    if (this.avoid) keep(this.avoid.x, this.avoid.z, 34, 6);

    // Tourers swing left and right, that looks alive and throws spray
    const swing = r.sim ? 0 : Math.sin(this.time * 0.7 + r.phase) * 0.5;
    const off = wrap(Math.atan2(dx, dz) + swing - r.yaw);
    const turn = r.air ? 0 : clamp(off * 1.7, -1.35, 1.35);
    r.yaw = wrap(r.yaw + turn * dt);
    const want = r.pace * (1 - Math.min(0.45, Math.abs(turn) * 0.28));
    r.speed += (want - r.speed) * Math.min(1, dt * (r.air ? 0.1 : 1.1));
    const fx = Math.sin(r.yaw);
    const fz = Math.cos(r.yaw);
    r.x += fx * r.speed * dt;
    r.z += fz * r.speed * dt;

    // Rides on the water; when a wave drops away faster than it can fall, it flies
    const here = this.water(r, r.x, r.z, surf);
    const nose = this.water(r, r.x + fx * 1.5, r.z + fz * 1.5, surf);
    const tail = this.water(r, r.x - fx * 1.3, r.z - fz * 1.3, surf);
    r.vy -= GRAVITY * dt;
    const y = r.y + r.vy * dt;
    const was = r.air;
    if (y <= here) {
      const hit = r.vy;
      const rise = (here - r.y) / dt;
      r.y = here;
      r.vy = clamp(rise, -6, 5.2);
      r.air = false;
      if (was && hit < -2.5 && away < 260) this.splash(r, 26, 3.4);
    } else {
      r.y = y;
      r.air = y - here > 0.18;
      if (r.air && !was && away < 260) this.splash(r, 14, 2.6);
    }
    const slope = r.air ? clamp(-r.vy * 0.07, -0.42, 0.34) : -Math.atan2(nose - tail, 2.8) - 0.05 - r.speed * 0.005;
    r.pitch += (slope - r.pitch) * Math.min(1, dt * (r.air ? 3 : 9));
    r.lean += (clamp(-turn * 0.42, -0.5, 0.5) - r.lean) * Math.min(1, dt * 5);

    // Rooster tail, and spray to the outside in a turn
    if (!r.air && r.speed > 5 && away < 170 && Math.random() < dt * 46) {
      this.spray.emit(r.x - fx * 1.5, r.y + 0.15, r.z - fz * 1.5, -fx * 2 + (Math.random() - 0.5) * 1.6, 2.6 + Math.random() * 2.2, -fz * 2 + (Math.random() - 0.5) * 1.6, 0.8);
      if (Math.abs(turn) > 0.55) {
        const side = turn > 0 ? 1 : -1;
        this.spray.emit(r.x - fz * side * -0.6, r.y + 0.1, r.z + fx * side * -0.6, -fz * side * -3.2, 1.6 + Math.random(), fx * side * -3.2, 0.7);
      }
    }

    const t = r.trail;
    if (r.trailCount === 0 || Math.hypot(r.x - t[0]!, r.z - t[1]!) > TRAIL_GAP) {
      t.copyWithin(2, 0, (TRAIL - 1) * 2);
      t[0] = r.x;
      t[1] = r.z;
      r.trailCount = Math.min(TRAIL, r.trailCount + 1);
    }
  }

  private splash(r: Jetski, count: number, power: number): void {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      this.spray.emit(r.x + Math.sin(a) * 0.6, r.y + 0.1, r.z + Math.cos(a) * 0.9, Math.sin(a) * power * 0.7, power * (0.6 + Math.random() * 0.7), Math.cos(a) * power * 0.7, 0.9);
    }
  }

  private layFoam(r: Jetski, slot: number, surf: SurfWavesLayer): void {
    const base = slot * TRAIL * 2;
    const t = r.trail;
    const fx = Math.sin(r.yaw);
    const fz = Math.cos(r.yaw);
    for (let i = 0; i < TRAIL; i += 1) {
      const k = Math.min(i, Math.max(0, r.trailCount - 1));
      const x = i === 0 ? r.x - fx : t[k * 2]!;
      const z = i === 0 ? r.z - fz : t[k * 2 + 1]!;
      const ahead = Math.max(0, k - 1);
      let dx = (i <= 1 ? r.x : t[ahead * 2]!) - x;
      let dz = (i <= 1 ? r.z : t[ahead * 2 + 1]!) - z;
      const d = Math.hypot(dx, dz);
      if (d < 0.01) {
        dx = fx;
        dz = fz;
      } else {
        dx /= d;
        dz /= d;
      }
      const wide = 0.45 + i * 0.075;
      const y = this.water(r, x, z, surf) + 0.07;
      const v = base + i * 2;
      this.foamPos.set([x + dz * wide, y, z - dx * wide, x - dz * wide, y, z + dx * wide], v * 3);
      const a = i >= r.trailCount ? 0 : (1 - i / (TRAIL - 1)) * 0.8 * (r.air && i < 2 ? 0 : 1);
      this.foamCol[v * 4 + 3] = a;
      this.foamCol[v * 4 + 7] = a;
    }
  }
}
