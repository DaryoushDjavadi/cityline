import * as THREE from "three";
import {
  CONSTRUCTION_VAN_CELLS_PER_TICK,
  cellCoords,
  cellToWorld,
  cityGroundY,
  constructionVehicles,
  type CityState,
  type ConstructionJob,
} from "../../../shared/src/index.ts";
import { fleetObject, loadFleet } from "./cityFleet.ts";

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

function mergeColored(parts: { geo: THREE.BufferGeometry; color: number }[]): THREE.BufferGeometry {
  let totalVerts = 0;
  const nonIndexed = parts.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    totalVerts += g.attributes.position.count;
    return { g, color: new THREE.Color(p.color) };
  });
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const { g, color } of nonIndexed) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    for (let i = 0; i < pos.count; i += 1) {
      positions[(offset + i) * 3] = pos.getX(i);
      positions[(offset + i) * 3 + 1] = pos.getY(i);
      positions[(offset + i) * 3 + 2] = pos.getZ(i);
      if (norm) {
        normals[(offset + i) * 3] = norm.getX(i);
        normals[(offset + i) * 3 + 1] = norm.getY(i);
        normals[(offset + i) * 3 + 2] = norm.getZ(i);
      }
      colors[(offset + i) * 3] = color.r;
      colors[(offset + i) * 3 + 1] = color.g;
      colors[(offset + i) * 3 + 2] = color.b;
    }
    offset += pos.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return merged;
}

function boxPart(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, rotX = 0) {
  const geo = new THREE.BoxGeometry(sx, sy, sz);
  if (rotX) geo.rotateX(rotX);
  geo.translate(x, y, z);
  return { geo, color };
}

function cylPart(x: number, y: number, z: number, r: number, len: number, color: number, rotZ = 0, rotX = 0) {
  const geo = new THREE.CylinderGeometry(r, r, len, 10);
  if (rotZ) geo.rotateZ(rotZ);
  if (rotX) geo.rotateX(rotX);
  geo.translate(x, y, z);
  return { geo, color };
}

/**
 * 0.172: Detailed 3D Baustellen-Transporter / Pritschenwagen (+Z forward).
 * Construction yellow-orange cab, flatbed loaded with timber, bricks, cones & aluminum ladder.
 */
function buildConstructionVanGeometry(): THREE.BufferGeometry {
  const YELLOW = 0xf2a01b;
  const ORANGE = 0xe8641c;
  const DARK = 0x2e3338;
  const GLASS = 0x8cc0d8;
  const SILVER = 0xd2dae2;
  const parts = [
    // Chassis & bumpers with red-white hazard accents
    boxPart(0, 0.42, 0, 1.78, 0.24, 4.35, DARK),
    boxPart(0, 0.36, 2.22, 1.88, 0.24, 0.18, 0x3b4046),
    boxPart(-0.56, 0.38, 2.32, 0.44, 0.14, 0.04, 0xd8382c),
    boxPart(0.56, 0.38, 2.32, 0.44, 0.14, 0.04, 0xd8382c),
    boxPart(0, 0.38, 2.32, 0.56, 0.14, 0.04, 0xf6f2e8),
    boxPart(0, 0.36, -2.22, 1.88, 0.24, 0.18, 0x3b4046),
    boxPart(-0.56, 0.38, -2.32, 0.44, 0.14, 0.04, 0xd8382c),
    boxPart(0.56, 0.38, -2.32, 0.44, 0.14, 0.04, 0xd8382c),
    boxPart(0, 0.38, -2.32, 0.56, 0.14, 0.04, 0xf6f2e8),

    // Forward cab (yellow-orange) + hood + grille
    boxPart(0, 0.86, 1.25, 1.84, 0.72, 1.62, YELLOW),
    boxPart(0, 1.46, 0.96, 1.78, 0.62, 1.26, YELLOW),
    boxPart(0, 1.79, 0.94, 1.74, 0.08, 1.2, ORANGE),
    // Radiator grille & headlights
    boxPart(0, 0.78, 2.08, 1.05, 0.3, 0.06, DARK),
    boxPart(-0.68, 0.78, 2.08, 0.28, 0.16, 0.06, 0xfff0b8),
    boxPart(0.68, 0.78, 2.08, 0.28, 0.16, 0.06, 0xfff0b8),
    // Windshield & side windows
    boxPart(0, 1.46, 1.6, 1.56, 0.5, 0.08, GLASS, -0.18),
    boxPart(-0.9, 1.46, 1.02, 0.06, 0.46, 0.92, GLASS),
    boxPart(0.9, 1.46, 1.02, 0.06, 0.46, 0.92, GLASS),
    // Side mirrors
    boxPart(-1.02, 1.38, 1.42, 0.18, 0.18, 0.12, DARK),
    boxPart(1.02, 1.38, 1.42, 0.18, 0.18, 0.12, DARK),

    // Flatbed cargo tray (Pritsche) with drop-sides
    boxPart(0, 0.66, -0.94, 1.9, 0.16, 2.52, 0x8b6b43),
    boxPart(-0.92, 0.96, -0.94, 0.08, 0.46, 2.52, YELLOW),
    boxPart(0.92, 0.96, -0.94, 0.08, 0.46, 2.52, YELLOW),
    boxPart(0, 0.96, -2.18, 1.9, 0.46, 0.08, YELLOW),
    // Taillights
    boxPart(-0.72, 0.62, -2.23, 0.26, 0.14, 0.06, 0xe2382e),
    boxPart(0.72, 0.62, -2.23, 0.26, 0.14, 0.06, 0xe2382e),

    // Cargo on flatbed: timber beams, red brick stack, tool chest & safety cone
    boxPart(-0.34, 0.96, -0.96, 0.72, 0.34, 2.15, 0xc49558),
    boxPart(0.42, 0.96, -1.28, 0.64, 0.34, 0.78, 0xb85238),
    boxPart(0.42, 0.98, -0.32, 0.62, 0.38, 0.54, 0x3b6078),

    // Steel rack + silver aluminum ladder carried above the flatbed & cab roof
    boxPart(-0.84, 1.48, 0.24, 0.08, 1.12, 0.08, DARK),
    boxPart(0.84, 1.48, 0.24, 0.08, 1.12, 0.08, DARK),
    boxPart(-0.84, 1.48, -2.06, 0.08, 1.12, 0.08, DARK),
    boxPart(0.84, 1.48, -2.06, 0.08, 1.12, 0.08, DARK),
    boxPart(0, 2.02, 0.24, 1.76, 0.08, 0.08, DARK),
    boxPart(0, 2.02, -2.06, 1.76, 0.08, 0.08, DARK),
    // Aluminum ladder rails & rungs
    boxPart(-0.46, 2.1, -0.78, 0.06, 0.08, 3.05, SILVER),
    boxPart(-0.04, 2.1, -0.78, 0.06, 0.08, 3.05, SILVER),
    boxPart(-0.25, 2.1, 0.45, 0.42, 0.05, 0.05, SILVER),
    boxPart(-0.25, 2.1, 0.0, 0.42, 0.05, 0.05, SILVER),
    boxPart(-0.25, 2.1, -0.45, 0.42, 0.05, 0.05, SILVER),
    boxPart(-0.25, 2.1, -0.9, 0.42, 0.05, 0.05, SILVER),
    boxPart(-0.25, 2.1, -1.35, 0.42, 0.05, 0.05, SILVER),
    boxPart(-0.25, 2.1, -1.8, 0.42, 0.05, 0.05, SILVER),

    // Beacon mount base on cab roof
    cylPart(0.28, 1.88, 1.18, 0.14, 0.1, DARK),

    // 4 sturdy wheels + steel rims
    cylPart(-0.92, 0.4, 1.32, 0.38, 0.28, 0x222528, Math.PI / 2),
    cylPart(0.92, 0.4, 1.32, 0.38, 0.28, 0x222528, Math.PI / 2),
    cylPart(-0.92, 0.4, -1.28, 0.38, 0.28, 0x222528, Math.PI / 2),
    cylPart(0.92, 0.4, -1.28, 0.38, 0.28, 0x222528, Math.PI / 2),
    cylPart(-0.95, 0.4, 1.32, 0.2, 0.29, SILVER, Math.PI / 2),
    cylPart(0.95, 0.4, 1.32, 0.2, 0.29, SILVER, Math.PI / 2),
    cylPart(-0.95, 0.4, -1.28, 0.2, 0.29, SILVER, Math.PI / 2),
    cylPart(0.95, 0.4, -1.28, 0.2, 0.29, SILVER, Math.PI / 2),
  ];
  return mergeColored(parts);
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

      const wy = cityGroundY(city, wx, wz) + 0.06;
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
