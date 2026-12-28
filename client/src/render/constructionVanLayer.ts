import { streetY } from "./roadTiles.ts";
import * as THREE from "three";
import {
  CONSTRUCTION_VAN_CELLS_PER_TICK,
  cellCoords,
  cellToWorld,
  constructionVehicles,
  type CityState,
  type ConstructionJob,
} from "../../../shared/src/index.ts";
import { fleetObject, loadFleet } from "./cityFleet.ts";
import { HUE, Yard, type P3 } from "./shipyard.ts";

interface VanVisual {
  machine?: THREE.Group;
  id: number;
  group: THREE.Group;
  beaconDome: THREE.Mesh;
  beaconGlow: THREE.Mesh;
  beaconMat: THREE.MeshBasicMaterial;
  glowMat: THREE.MeshBasicMaterial;
  visualStep: number;
  lastRouteKey: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  job: ConstructionJob;
}

/** Pritschenwagen der Baufirma (+Z vorn): gelbes Führerhaus, Holz, Ziegel, Zementsäcke, Leiter auf dem Gestell. */
export function buildConstructionVanGeometry(): THREE.BufferGeometry {
  const y = new Yard();
  y.box([0, 0.44, 0], [1.2, 0.2, 4.3], HUE.plum);
  // Stoßstangen mit rot-weißen Warnstreifen
  for (const [z, dir] of [[2.2, 1], [-2.2, -1]] as const) {
    y.block([0, 0.26, z], [1.9, 0.24, 0.22], HUE.cream, 0.04);
    for (let i = 0; i < 4; i += 1) {
      const x = -0.8 + i * 0.44;
      const p: P3[] = [[x, 0.29, z + dir * 0.115], [x + 0.2, 0.29, z + dir * 0.115], [x + 0.32, 0.46, z + dir * 0.115], [x + 0.12, 0.46, z + dir * 0.115]];
      if (dir < 0) p.reverse();
      y.quad(p[0]!, p[1]!, p[2]!, p[3]!, HUE.brick);
    }
  }
  // Führerhaus mit kurzer Haube
  y.prism([[0.42, 0.52], [2.1, 0.52], [2.1, 0.96], [1.98, 1.14], [0.42, 1.22]], () => 0.92, HUE.yellow);
  y.prism([[0.42, 1.18], [1.78, 1.13], [1.5, 1.76], [0.42, 1.76]], (h) => 0.88 - (h - 1.14) * 0.1, HUE.yellow);
  y.block([0, 1.74, 0.94], [1.7, 0.12, 1.24], HUE.cream, 0.05).box([0, 0.72, 1.24], [1.86, 0.1, 1.68], HUE.orange);
  const front = (x: number, h: number): P3 => [x, h, 1.78 - ((h - 1.13) / 0.63) * 0.28 + 0.012];
  y.quad(front(-0.76, 1.2), front(0.76, 1.2), front(0.72, 1.7), front(-0.72, 1.7), HUE.glass).bar(front(-0.78, 1.18), front(0.78, 1.18), 0.022, HUE.plum);
  for (const x of [-0.34, 0.3]) y.bar(front(x, 1.21), front(x + 0.26, 1.36), 0.012, HUE.plumDark, 3);
  for (const side of [-1, 1]) {
    const w = (h: number): number => side * (0.888 - (h - 1.14) * 0.1);
    const p: P3[] = [[w(1.24), 1.24, 0.56], [w(1.24), 1.24, 1.64], [w(1.68), 1.68, 1.44], [w(1.68), 1.68, 0.56]];
    if (side > 0) y.quad(p[1]!, p[0]!, p[3]!, p[2]!, HUE.glass);
    else y.quad(p[0]!, p[1]!, p[2]!, p[3]!, HUE.glass);
    y.bar([w(1.24), 1.24, 1.06], [w(1.68), 1.68, 1.04], 0.022, HUE.yellow).box([side * 0.93, 1.06, 0.74], [0.02, 0.04, 0.16], HUE.plum);
    y.bar([side * 0.86, 1.34, 1.6], [side * 1.02, 1.36, 1.64], 0.016, HUE.plum).box([side * 1.03, 1.34, 1.64], [0.05, 0.24, 0.14], HUE.plum);
    y.cyl([side * 0.68, 0.8, 2.11], 0.12, 0.05, 0xfff1bf, [Math.PI / 2, 0, 0], 9).box([side * 0.68, 0.62, 2.11], [0.2, 0.06, 0.03], HUE.orange).box([side * 0.74, 0.62, -2.24], [0.24, 0.12, 0.04], 0xf0382c);
    for (const z of [1.32, -1.28]) {
      y.cyl([side * 0.92, 0.4, z], 0.38, 0.28, HUE.plumDark, [0, 0, Math.PI / 2], 12).cyl([side * 0.92, 0.4, z], 0.21, 0.31, HUE.cream, [0, 0, Math.PI / 2], 8).cyl([side * 0.92, 0.4, z], 0.08, 0.35, HUE.plum, [0, 0, Math.PI / 2], 6);
      for (let i = 0; i < 4; i += 1) {
        const at = (k: number): P3 => [side * 0.93, 0.42 + Math.sin((k * Math.PI) / 4) * 0.45, z + Math.cos((k * Math.PI) / 4) * 0.45];
        y.bar(at(i), at(i + 1), 0.045, HUE.plum);
      }
    }
    // Bordwand
    y.box([side * 0.93, 0.93, -0.92], [0.07, 0.36, 2.5], HUE.yellow).box([side * 0.93, 1.12, -0.92], [0.09, 0.04, 2.52], HUE.cream);
    for (const z of [-2.1, -0.92, 0.26]) y.box([side * 0.955, 0.92, z], [0.05, 0.38, 0.08], HUE.plum);
  }
  y.box([0, 0.78, 2.12], [0.9, 0.24, 0.03], HUE.plum);
  for (let i = 0; i < 3; i += 1) y.box([0, 0.71 + i * 0.07, 2.14], [0.84, 0.028, 0.02], HUE.cream);
  // Ladefläche mit Bohlen
  for (let i = 0; i < 6; i += 1) y.box([-0.78 + i * 0.312, 0.68, -0.92], [0.3, 0.12, 2.52], i % 2 ? HUE.wood : 0xb98049);
  y.box([0, 0.93, -2.16], [1.9, 0.36, 0.07], HUE.yellow).box([0, 1.12, -2.16], [1.92, 0.04, 0.09], HUE.cream);
  // Bretterstapel, Ziegelpalette, Zementsäcke, Leitkegel, Schaufel
  for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) y.box([-0.66 + c * 0.2, 0.79 + r * 0.1, -0.96 + ((r + c) % 2) * 0.07], [0.18, 0.085, 2.1], (r + c) % 2 ? HUE.wood : 0xd9a469);
  y.box([0.42, 0.77, -1.6], [0.72, 0.06, 0.72], HUE.woodDark);
  for (let r = 0; r < 3; r += 1) for (let c = 0; c < 6; c += 1) y.box([0.24 + (c % 2) * 0.36, 0.86 + r * 0.125, -1.82 + Math.floor(c / 2) * 0.22], [0.34, 0.11, 0.2], (r + c) % 3 ? HUE.brick : HUE.orange);
  for (const [x, h, z, a] of [[0.44, 0.84, -0.86, 0.1], [0.42, 0.98, -0.82, -0.15], [0.44, 0.84, -0.46, -0.08]] as const) y.geo(new THREE.IcosahedronGeometry(1, 1).scale(0.3, 0.085, 0.19), HUE.cream, [x, h, z], [0, a, 0]);
  y.box([0.46, 0.76, 0.04], [0.32, 0.04, 0.32], HUE.orange).cyl([0.46, 0.98, 0.04], 0.12, 0.42, HUE.orange, undefined, 8, 0.03).cyl([0.46, 0.96, 0.04], 0.092, 0.1, HUE.white, undefined, 8, 0.07);
  // Gestell und Leiter
  for (const z of [0.3, -2.04]) {
    for (const x of [-0.86, 0.86]) y.bar([x, 0.8, z], [x, 2.0, z], 0.04, HUE.plum);
    y.bar([-0.9, 2.0, z], [0.9, 2.0, z], 0.045, HUE.plum);
  }
  for (const x of [-0.5, -0.06]) y.box([x, 2.08, -0.72], [0.05, 0.09, 3.2], HUE.steel);
  for (let i = 0; i < 9; i += 1) y.bar([-0.5, 2.08, -2.16 + i * 0.36], [-0.06, 2.08, -2.16 + i * 0.36], 0.022, HUE.steel);
  y.bar([0.3, 2.07, -2.1], [0.3, 2.07, 0.2], 0.024, HUE.wood, 5).box([0.3, 2.07, 0.4], [0.24, 0.03, 0.34], HUE.stone).bar([0.6, 2.09, -2.2], [0.6, 2.09, 0.7], 0.05, HUE.orange, 6);
  y.cyl([0.28, 1.9, 1.18], 0.14, 0.1, HUE.plum, undefined, 9);
  return y.done();
}

/**
 * 0.172: Renders 3D construction vans driving from the Baufirma to the target house,
 * parked roadside with a flashing orange warning beacon during multi-phase construction,
 * and driving back to the Baufirma on completion.
 */
export class ConstructionVanLayer {
  readonly group = new THREE.Group();
  private readonly bodyGeo = buildConstructionVanGeometry();
  private readonly bodyMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.58,
    metalness: 0.18,
  });
  private readonly beaconGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.2, 10);
  private readonly glowGeo = new THREE.SphereGeometry(0.32, 10, 8);
  private readonly visuals = new Map<number, VanVisual>();
  private city: CityState | null = null;
  private time = 0;

  sync(city: CityState): void {
    this.city = city;
    const jobs = constructionVehicles(city);
    const alive = new Set<number>();

    for (const job of jobs) {
      if (!job.path || job.path.length === 0) continue;
      alive.add(job.id);
      let vis = this.visuals.get(job.id);
      if (!vis) {
        vis = this.createVisual(job);
        this.visuals.set(job.id, vis);
        this.group.add(vis.group);
      }
      const routeKey = `${job.status ?? "building"}:${job.path[0]}:${job.path[job.path.length - 1]}`;
      if (vis.lastRouteKey !== routeKey) {
        vis.lastRouteKey = routeKey;
        vis.visualStep = job.pathStep ?? 0;
      }
      vis.job = job;
    }

    for (const [id, vis] of this.visuals) {
      if (alive.has(id)) continue;
      this.group.remove(vis.group);
      vis.beaconMat.dispose();
      vis.glowMat.dispose();
      this.visuals.delete(id);
    }
  }

  private createVisual(job: ConstructionJob): VanVisual {
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.bodyGeo, this.bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff8c1a });
    const beaconDome = new THREE.Mesh(this.beaconGeo, beaconMat);
    beaconDome.position.set(0.28, 2.02, 1.18);
    group.add(beaconDome);

    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffaa22,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const beaconGlow = new THREE.Mesh(this.glowGeo, glowMat);
    beaconGlow.position.set(0.28, 2.04, 1.18);
    group.add(beaconGlow);

    return {
      id: job.id,
      group,
      beaconDome,
      beaconGlow,
      beaconMat,
      glowMat,
      visualStep: job.pathStep ?? 0,
      lastRouteKey: "",
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      job,
    };
  }

  paint(dt: number): void {
    const city = this.city;
    if (!city) return;
    this.time += dt;

    for (const vis of this.visuals.values()) {
      const { job } = vis;
      const path = job.path;
      if (!path || path.length === 0) continue;

      const status = job.status ?? "building";
      const targetStep = status === "building" ? path.length - 1 : (job.pathStep ?? 0);

      if (status === "driving_to_site" || status === "returning") {
        // Smooth continuous movement along road cells
        const maxSpeed = CONSTRUCTION_VAN_CELLS_PER_TICK * 2.2;
        const diff = targetStep - vis.visualStep;
        if (Math.abs(diff) > 3.5) {
          vis.visualStep = targetStep;
        } else {
          vis.visualStep += Math.sign(diff) * Math.min(Math.abs(diff), maxSpeed * dt);
        }
      } else {
        vis.visualStep = path.length - 1;
      }

      const maxIdx = path.length - 1;
      const clamped = Math.max(0, Math.min(maxIdx, vis.visualStep));
      const idx0 = Math.min(maxIdx, Math.floor(clamped));
      const idx1 = Math.min(maxIdx, idx0 + 1);
      const frac = clamped - idx0;

      const c0 = cellCoords(city, path[idx0]!);
      const c1 = cellCoords(city, path[idx1]!);
      const w0 = cellToWorld(city, c0.x, c0.y);
      const w1 = cellToWorld(city, c1.x, c1.y);

      let wx = w0.x + (w1.x - w0.x) * frac;
      let wz = w0.z + (w1.z - w0.z) * frac;
      let dx = w1.x - w0.x;
      let dz = w1.z - w0.z;

      if (Math.hypot(dx, dz) < 0.01 && idx0 > 0) {
        const prev = cellCoords(city, path[idx0 - 1]!);
        const wp = cellToWorld(city, prev.x, prev.y);
        dx = w0.x - wp.x;
        dz = w0.z - wp.z;
      }

      if (status === "building") {
        // Park neatly at the curb facing parallel to the road on the house's side
        const houseC = cellCoords(city, job.houseCell);
        const houseW = cellToWorld(city, houseC.x, houseC.y);
        const toHouseX = houseW.x - w0.x;
        const toHouseZ = houseW.z - w0.z;
        const dist = Math.hypot(toHouseX, toHouseZ) || 1;
        // Pull over toward the house curb (3.0 units from road centerline)
        wx = w0.x + (toHouseX / dist) * 3.0;
        wz = w0.z + (toHouseZ / dist) * 3.0;
        // Align parallel to the curb
        if (Math.abs(toHouseX) > Math.abs(toHouseZ)) {
          vis.yaw = toHouseX > 0 ? 0 : Math.PI;
        } else {
          vis.yaw = toHouseZ > 0 ? Math.PI / 2 : -Math.PI / 2;
        }
      } else {
        const len = Math.hypot(dx, dz) || 1;
        const nx = dx / len;
        const nz = dz / len;
        // Right-hand lane offset
        const rightX = -nz;
        const rightZ = nx;
        wx += rightX * 1.65;
        wz += rightZ * 1.65;
        vis.yaw = Math.atan2(nx, nz);
      }

      const wy = streetY(city, wx, wz) + 0.01;
      vis.x = wx;
      vis.y = wy;
      vis.z = wz;
      vis.group.position.set(wx, wy, wz);
      vis.group.rotation.set(0, vis.yaw, 0);

      // Neben dem Transporter steht während der Bauphase eine Maschine an der Straße.
      if (status === "building" && !vis.machine) {
        void loadFleet();
        const machine = fleetObject((["bagger", "radlader", "walze", "kran"] as const)[vis.id % 4]);
        if (machine) {
          machine.position.set(0, 0, -7);
          vis.group.add(machine);
          vis.machine = machine;
        }
      }
      if (vis.machine) vis.machine.visible = status === "building";

      // Flashing orange warning beacon (Rundumleuchte) while driving or parked at site
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 9.5 + vis.id * 1.7);
      const bright = pulse > 0.35;
      vis.beaconMat.color.setHex(bright ? 0xffae1a : 0x7c430d);
      vis.glowMat.opacity = bright ? 0.32 + pulse * 0.42 : 0.06;
      const gScale = 0.8 + pulse * 0.55;
      vis.beaconGlow.scale.set(gScale, gScale, gScale);
    }
  }

  dispose(): void {
    for (const vis of this.visuals.values()) {
      vis.beaconMat.dispose();
      vis.glowMat.dispose();
    }
    this.visuals.clear();
    this.bodyGeo.dispose();
    this.bodyMat.dispose();
    this.beaconGeo.dispose();
    this.glowGeo.dispose();
  }
}
