/**
 * 0.176: 3D Wild Animals in the city wilderness + Ranger Safari Truck & animated Zoo-Rangers.
 */
import { streetY } from "./roadTiles.ts";
import * as THREE from "three";
import {
  CELL_SIZE,
  SAFARI_ON_FOOT_TICKS,
  SAFARI_TRUCK_CELLS_PER_TICK,
  activeWildlife,
  cellCoords,
  cellToWorld,
  cityGroundY,
  type CityState,
  type SafariMission,
  type WildAnimalState,
} from "../../../shared/src/index.ts";
import { animalPoseGeometry, type AnimalAnimPose } from "./zooModels.ts";
import { animateStaffRig, buildArticulatedRangerRig, type ArticulatedStaffRig } from "./staffFigure.ts";

function gridToWorld(city: CityState, gx: number, gy: number): { x: number; z: number } {
  return {
    x: (gx - city.width / 2) * CELL_SIZE,
    z: (gy - city.height / 2) * CELL_SIZE,
  };
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * t;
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
 * Handcrafted 3D Zoo-Ranger Safari Truck (Parkgrün & Sand, Streifen, Überrollbügel,
 * Dachgepäckträger & offener Transport-Käfig auf der Ladefläche).
 */
function buildSafariTruckGeometry(): THREE.BufferGeometry {
  const green = 0x26513a;
  const greenDark = 0x1a3828;
  const sand = 0xd8c394;
  const stripe = 0xf2b33d;
  const steel = 0x2c3234;
  const glass = 0x8cc2dc;
  const tire = 0x1e2022;
  const rim = 0xc5beb0;
  const cageBar = 0x3b4442;
  const bedWood = 0x8b6742;

  const parts: { geo: THREE.BufferGeometry; color: number }[] = [
    // Chassis & rugged underbody
    boxPart(0, 0.56, 0, 1.9, 0.24, 4.7, steel),
    // Lower sand rocker panels & fenders
    boxPart(0, 0.88, 0.15, 2.04, 0.42, 4.45, sand),
    // Upper hood (Parkgrün)
    boxPart(0, 1.28, 1.48, 1.88, 0.46, 1.62, green),
    // Gold/sand safari stripe along hood & doors
    boxPart(0, 1.13, 0.92, 2.08, 0.12, 2.75, stripe),
    // Front bullbar & bumper
    boxPart(0, 0.84, 2.42, 2.08, 0.28, 0.22, steel),
    boxPart(0, 1.16, 2.46, 1.45, 0.08, 0.08, steel),
    boxPart(-0.55, 1.0, 2.46, 0.08, 0.36, 0.08, steel),
    boxPart(0.55, 1.0, 2.46, 0.08, 0.36, 0.08, steel),
    // Grille & headlights
    boxPart(0, 1.18, 2.31, 1.22, 0.34, 0.08, greenDark),
    boxPart(-0.74, 1.2, 2.31, 0.26, 0.2, 0.08, 0xfff5c4),
    boxPart(0.74, 1.2, 2.31, 0.26, 0.2, 0.08, 0xfff5c4),
    // Cab body & roof (Parkgrün + Sand roof)
    boxPart(0, 1.62, 0.26, 1.92, 0.96, 1.38, green),
    boxPart(0, 2.16, 0.22, 1.94, 0.12, 1.46, sand),
    // Windshield & side windows
    boxPart(0, 1.72, 0.94, 1.68, 0.54, 0.1, glass, -0.22),
    boxPart(0, 1.72, 0.24, 1.96, 0.48, 0.98, glass),
    // Roof rack (Dachgepäckträger)
    boxPart(0, 2.28, 0.22, 1.62, 0.06, 1.22, steel),
    boxPart(-0.78, 2.34, 0.22, 0.06, 0.12, 1.22, steel),
    boxPart(0.78, 2.34, 0.22, 0.06, 0.12, 1.22, steel),
    // Rear flatbed deck
    boxPart(0, 1.06, -1.32, 1.96, 0.2, 2.02, bedWood),
    boxPart(-0.94, 1.26, -1.32, 0.1, 0.38, 2.02, green),
    boxPart(0.94, 1.26, -1.32, 0.1, 0.38, 2.02, green),
    boxPart(0, 1.24, -2.31, 1.96, 0.34, 0.1, sand),
    // Rollbar (Überrollbügel) behind cab
    cylPart(-0.84, 1.74, -0.42, 0.065, 1.15, steel),
    cylPart(0.84, 1.74, -0.42, 0.065, 1.15, steel),
    cylPart(0, 2.28, -0.42, 0.065, 1.72, steel, Math.PI / 2),
    // Open Safari Transport Cage (Käfig-Aufbau) on flatbed
    boxPart(-0.86, 1.82, -2.18, 0.08, 1.05, 0.08, cageBar),
    boxPart(0.86, 1.82, -2.18, 0.08, 1.05, 0.08, cageBar),
    boxPart(-0.86, 1.82, -1.32, 0.07, 1.05, 0.07, cageBar),
    boxPart(0.86, 1.82, -1.32, 0.07, 1.05, 0.07, cageBar),
    boxPart(-0.86, 2.3, -1.3, 0.08, 0.08, 1.84, cageBar),
    boxPart(0.86, 2.3, -1.3, 0.08, 0.08, 1.84, cageBar),
    boxPart(0, 2.3, -2.18, 1.8, 0.08, 0.08, cageBar),
    boxPart(0, 2.3, -1.3, 1.8, 0.06, 0.06, cageBar),
    // Rear tail lights
    boxPart(-0.78, 1.15, -2.36, 0.24, 0.16, 0.06, 0xe2452b),
    boxPart(0.78, 1.15, -2.36, 0.24, 0.16, 0.06, 0xe2452b),
    // 4 chunky off-road wheels
    ...[-1.02, 1.02].flatMap((wx) =>
      [-1.42, 1.38].flatMap((wz) => [
        cylPart(wx, 0.48, wz, 0.48, 0.34, tire, Math.PI / 2),
        cylPart(wx + (wx > 0 ? 0.03 : -0.03), 0.48, wz, 0.24, 0.32, rim, Math.PI / 2),
      ]),
    ),
  ];
  return mergeColored(parts);
}

interface WildVisual {
  id: number;
  species: string;
  group: THREE.Group;
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
  alertPin: THREE.Group;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetZ: number;
  heading: number;
  targetHeading: number;
  mood: WildAnimalState["mood"];
  pose: AnimalAnimPose;
  walkPhase: number;
}

interface MissionVisual {
  id: number;
  group: THREE.Group;
  truckGroup: THREE.Group;
  beaconDome: THREE.Mesh;
  beaconGlow: THREE.Mesh;
  beaconMat: THREE.MeshBasicMaterial;
  glowMat: THREE.MeshBasicMaterial;
  cargoSlot: THREE.Group;
  cargoSpecies: string | null;
  rangers: {
    group: THREE.Group;
    rig: ArticulatedStaffRig;
    x: number;
    z: number;
    heading: number;
    phase: number;
  }[];
  visualProgress: number;
  truckX: number;
  truckY: number;
  truckZ: number;
  truckYaw: number;
  mission: SafariMission;
}

const ANIMAL_SCALE = 1.65;

export class WildlifeLayer {
  readonly group = new THREE.Group();
  private readonly animalMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly truckGeo = buildSafariTruckGeometry();
  private readonly truckMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly rangerMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private readonly ringGeo = new THREE.RingGeometry(1.15, 1.55, 24);
  private readonly animals = new Map<number, WildVisual>();
  private readonly missions = new Map<number, MissionVisual>();
  private readonly pickVec = new THREE.Vector3();
  private selectedId: number | null = null;
  private city: CityState | null = null;
  private elapsed = 0;

  constructor() {
    this.group.name = "wildlife-layer";
    this.ringGeo.rotateX(-Math.PI / 2);
  }

  setSelected(id: number | null): void {
    this.selectedId = id;
  }

  sync(city: CityState): void {
    this.city = city;
    const wl = activeWildlife(city);
    const seenAnimals = new Set<number>();
    const seenMissions = new Set<number>();

    if (wl) {
      for (const a of wl.animals) {
        if (a.mood === "captured") continue;
        seenAnimals.add(a.id);
        const w = gridToWorld(city, a.x, a.y);
        let vis = this.animals.get(a.id);
        if (!vis) {
          vis = this.createWildVisual(city, a, w.x, w.z);
          this.animals.set(a.id, vis);
          this.group.add(vis.group);
        }
        vis.targetX = w.x;
        vis.targetZ = w.z;
        vis.targetHeading = a.heading;
        vis.mood = a.mood;
      }

      for (const m of wl.missions) {
        seenMissions.add(m.id);
        let mv = this.missions.get(m.id);
        if (!mv) {
          mv = this.createMissionVisual(city, m);
          this.missions.set(m.id, mv);
          this.group.add(mv.group);
        }
        mv.mission = m;
      }
    }

    for (const [id, vis] of this.animals) {
      if (!seenAnimals.has(id)) {
        this.group.remove(vis.group);
        (vis.ring.material as THREE.Material).dispose();
        this.animals.delete(id);
      }
    }
    for (const [id, mv] of this.missions) {
      if (!seenMissions.has(id)) {
        this.group.remove(mv.group);
        mv.beaconMat.dispose();
        mv.glowMat.dispose();
        this.missions.delete(id);
      }
    }
  }

  private createWildVisual(city: CityState, a: WildAnimalState, wx: number, wz: number): WildVisual {
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(animalPoseGeometry(a.species, "idle0", 1), this.animalMat);
    mesh.scale.setScalar(ANIMAL_SCALE);
    mesh.castShadow = true;
    group.add(mesh);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf2b33d,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.y = 0.12;
    group.add(ring);

    // Subtle floating Parkschild warning diamond when attacking
    const alertPin = new THREE.Group();
    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshBasicMaterial({ color: 0xe2452b }),
    );
    diamond.position.y = 3.2;
    alertPin.add(diamond);
    alertPin.visible = false;
    group.add(alertPin);

    const gy = cityGroundY(city, wx, wz);
    group.position.set(wx, gy, wz);
    group.rotation.y = a.heading;

    return {
      id: a.id,
      species: a.species,
      group,
      mesh,
      ring,
      alertPin,
      x: wx,
      y: gy,
      z: wz,
      targetX: wx,
      targetZ: wz,
      heading: a.heading,
      targetHeading: a.heading,
      mood: a.mood,
      pose: "idle0",
      walkPhase: a.id * 1.3,
    };
  }

  private createMissionVisual(city: CityState, m: SafariMission): MissionVisual {
    const group = new THREE.Group();
    const truckGroup = new THREE.Group();
    const body = new THREE.Mesh(this.truckGeo, this.truckMat);
    body.castShadow = true;
    truckGroup.add(body);

    // Flashing amber/gold beacon on roof
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf2b33d });
    const beaconDome = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.22, 10), beaconMat);
    beaconDome.position.set(0, 2.38, 0.28);
    truckGroup.add(beaconDome);

    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xf2b33d,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const beaconGlow = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), glowMat);
    beaconGlow.position.set(0, 2.4, 0.28);
    truckGroup.add(beaconGlow);

    // Rear transport cage slot for captured wild animal!
    const cargoSlot = new THREE.Group();
    cargoSlot.position.set(0, 1.18, -1.32);
    cargoSlot.visible = false;
    truckGroup.add(cargoSlot);

    group.add(truckGroup);

    // 2 animated Zoo-Rangers
    const rangers = [0, 1].map((idx) => {
      const rig = buildArticulatedRangerRig(this.rangerMat, true);
      rig.root.scale.setScalar(1.18);
      rig.root.visible = false;
      group.add(rig.root);
      return {
        group: rig.root,
        rig,
        x: 0,
        z: 0,
        heading: 0,
        phase: idx * 2.1,
      };
    });

    const startCell = m.route[0] ?? m.startCell;
    const sc = cellCoords(city, startCell);
    const sw = cellToWorld(city, sc.x, sc.y);
    const sy = cityGroundY(city, sw.x, sw.z);
    truckGroup.position.set(sw.x, sy, sw.z);

    return {
      id: m.id,
      group,
      truckGroup,
      beaconDome,
      beaconGlow,
      beaconMat,
      glowMat,
      cargoSlot,
      cargoSpecies: null,
      rangers,
      visualProgress: m.progress,
      truckX: sw.x,
      truckY: sy,
      truckZ: sw.z,
      truckYaw: 0,
      mission: m,
    };
  }

  private sampleRoutePos(city: CityState, route: number[], prog: number): { x: number; z: number; yaw: number } {
    if (route.length === 0) return { x: 0, z: 0, yaw: 0 };
    const maxI = route.length - 1;
    const clamped = Math.max(0, Math.min(maxI, prog));
    const i0 = Math.floor(clamped);
    const i1 = Math.min(maxI, i0 + 1);
    const frac = clamped - i0;
    const c0 = cellCoords(city, route[i0]!);
    const c1 = cellCoords(city, route[i1]!);
    const w0 = cellToWorld(city, c0.x, c0.y);
    const w1 = cellToWorld(city, c1.x, c1.y);
    const x = w0.x + (w1.x - w0.x) * frac;
    const z = w0.z + (w1.z - w0.z) * frac;
    let yaw = 0;
    if (i1 !== i0) {
      yaw = Math.atan2(w1.x - w0.x, w1.z - w0.z);
    } else if (i0 > 0) {
      const cp = cellCoords(city, route[i0 - 1]!);
      const wp = cellToWorld(city, cp.x, cp.y);
      yaw = Math.atan2(w0.x - wp.x, w0.z - wp.z);
    }
    return { x, z, yaw };
  }

  paint(dt: number): void {
    if (!this.city) return;
    const city = this.city;
    this.elapsed += dt;

    // 1. Animate Wild Animals
    for (const vis of this.animals.values()) {
      const dx = vis.targetX - vis.x;
      const dz = vis.targetZ - vis.z;
      const dist = Math.hypot(dx, dz);
      const follow = Math.min(1, dt * 6.5);
      vis.x += dx * follow;
      vis.z += dz * follow;
      vis.y = cityGroundY(city, vis.x, vis.z);
      vis.heading = lerpAngle(vis.heading, vis.targetHeading, Math.min(1, dt * 8));

      const moving = dist > 0.08;
      vis.walkPhase += dt * (vis.mood === "attacking" || vis.mood === "fleeing" ? 9.5 : moving ? 5.8 : 2.1);
      let wantPose: AnimalAnimPose = "idle0";
      if (moving) {
        wantPose = `walk${Math.floor(vis.walkPhase * 2) % 6}` as AnimalAnimPose;
      } else {
        // Abwechselnd umschauen und grasen.
        const beat = Math.floor(vis.walkPhase / 6) % 3;
        wantPose = (beat === 2 ? `eat${Math.floor(vis.walkPhase * 1.6) % 3}` : `idle${Math.floor(vis.walkPhase) % 3}`) as AnimalAnimPose;
      }
      if (wantPose !== vis.pose) {
        vis.pose = wantPose;
        vis.mesh.geometry = animalPoseGeometry(vis.species, wantPose, 1);
      }

      const bounce = moving ? Math.abs(Math.sin(vis.walkPhase * 1.4)) * 0.14 : 0;
      vis.group.position.set(vis.x, vis.y + bounce, vis.z);
      vis.group.rotation.y = vis.heading;

      const selected = vis.id === this.selectedId;
      const attacking = vis.mood === "attacking";
      const ringMat = vis.ring.material as THREE.MeshBasicMaterial;
      if (selected) {
        ringMat.color.setHex(0xf2b33d);
        ringMat.opacity = 0.75 + Math.sin(this.elapsed * 5) * 0.15;
      } else if (attacking) {
        ringMat.color.setHex(0xe2452b);
        ringMat.opacity = 0.5 + Math.sin(this.elapsed * 7) * 0.25;
      } else {
        ringMat.opacity = 0;
      }
      vis.alertPin.visible = attacking;
      if (attacking) {
        vis.alertPin.rotation.y = this.elapsed * 2.8;
        vis.alertPin.position.y = Math.sin(this.elapsed * 5.5) * 0.28;
      }
    }

    // 2. Animate Safari Trucks & Disembarking Zoo-Rangers
    const flash = Math.sin(this.elapsed * 14) > 0;
    for (const mv of this.missions.values()) {
      const m = mv.mission;
      // Smoothly interpolate route progress
      const diff = m.progress - mv.visualProgress;
      const maxStep = SAFARI_TRUCK_CELLS_PER_TICK * dt * 6.2;
      if (Math.abs(diff) > 6) mv.visualProgress = m.progress;
      else mv.visualProgress += Math.sign(diff) * Math.min(Math.abs(diff), maxStep);

      const sample = this.sampleRoutePos(city, m.route, mv.visualProgress);
      const yawTarget = m.phase === "returning" ? sample.yaw + Math.PI : sample.yaw;
      mv.truckX = sample.x;
      mv.truckZ = sample.z;
      mv.truckY = streetY(city, sample.x, sample.z);
      mv.truckYaw = lerpAngle(mv.truckYaw, yawTarget, Math.min(1, dt * 10));
      mv.truckGroup.position.set(mv.truckX, mv.truckY, mv.truckZ);
      mv.truckGroup.rotation.y = mv.truckYaw;

      // Beacon light flash
      mv.beaconMat.color.setHex(flash ? 0xffd25a : 0xa9741a);
      mv.glowMat.opacity = flash ? 0.58 : 0.12;

      // Show captured animal inside rear transport cage while returning!
      const carrying = m.action === "capture" && m.phase === "returning";
      mv.cargoSlot.visible = carrying;
      if (carrying && mv.cargoSpecies !== m.species) {
        mv.cargoSlot.clear();
        const cargoMesh = new THREE.Mesh(animalPoseGeometry(m.species, "idle0", 1), this.animalMat);
        cargoMesh.scale.setScalar(0.95);
        mv.cargoSlot.add(cargoMesh);
        mv.cargoSpecies = m.species;
      }

      // 2 Zoo-Rangers step out during "on_foot" phase and confront/herd the wild animal
      const showRangers = m.phase === "on_foot";
      const wildVis = this.animals.get(m.wildId);
      const targetX = wildVis ? wildVis.x : mv.truckX + 4;
      const targetZ = wildVis ? wildVis.z : mv.truckZ + 4;
      const frac = Math.min(1, m.phaseTicks / Math.max(1, SAFARI_ON_FOOT_TICKS));
      // Out -> confront -> back to truck
      const approach = frac < 0.28 ? frac / 0.28 : frac < 0.78 ? 1 : Math.max(0, (1 - frac) / 0.22);

      for (let i = 0; i < mv.rangers.length; i += 1) {
        const r = mv.rangers[i]!;
        r.group.visible = showRangers;
        if (!showRangers) continue;
        const side = i === 0 ? -1 : 1;
        const truckSideX = mv.truckX + Math.cos(mv.truckYaw) * side * 1.65;
        const truckSideZ = mv.truckZ - Math.sin(mv.truckYaw) * side * 1.65;
        const dx = targetX - truckSideX;
        const dz = targetZ - truckSideZ;
        const dLen = Math.hypot(dx, dz) || 1;
        // Stop ~1.8 world units from the animal, flanking slightly left/right
        const stopDist = Math.max(0, dLen - 1.9);
        const perpX = (-dz / dLen) * side * 1.25;
        const perpZ = (dx / dLen) * side * 1.25;
        const goalX = truckSideX + (dx / dLen) * stopDist * approach + perpX * approach;
        const goalZ = truckSideZ + (dz / dLen) * stopDist * approach + perpZ * approach;
        const stepX = goalX - r.x;
        const stepZ = goalZ - r.z;
        const walking = Math.hypot(stepX, stepZ) > 0.08 || (frac > 0.25 && frac < 0.8);
        r.x = r.x === 0 && r.z === 0 ? truckSideX : r.x + stepX * Math.min(1, dt * 5.5);
        r.z = r.z === 0 && r.x === truckSideX ? truckSideZ : r.z + stepZ * Math.min(1, dt * 5.5);
        const ry = cityGroundY(city, r.x, r.z);
        r.heading = Math.atan2(targetX - r.x, targetZ - r.z);
        r.group.position.set(r.x, ry, r.z);
        r.group.rotation.y = r.heading;
        r.phase += dt * (walking ? 7.5 : 2.0);
        animateStaffRig(r.rig, r.phase, walking, walking ? "walk" : "idle");
      }
    }
  }

  pickWildAnimal(
    camera: THREE.Camera,
    ndcX: number,
    ndcY: number,
    isTouch = false,
    aspect = 1,
  ): WildAnimalState | null {
    if (!this.city) return null;
    const wl = activeWildlife(this.city);
    if (!wl || wl.animals.length === 0) return null;
    const maxR = isTouch ? 0.095 : 0.068;
    let best: WildAnimalState | null = null;
    let bestDist = maxR;
    for (const a of wl.animals) {
      if (a.mood === "captured") continue;
      const vis = this.animals.get(a.id);
      if (!vis) continue;
      this.pickVec.set(vis.x, vis.y + 1.15, vis.z).project(camera);
      if (this.pickVec.z < -1 || this.pickVec.z > 1) continue;
      const dx = (this.pickVec.x - ndcX) * aspect;
      const dy = this.pickVec.y - ndcY;
      const d = Math.hypot(dx, dy);
      if (d < bestDist) {
        bestDist = d;
        best = a;
      }
    }
    return best;
  }

  wildAnimalWorldPos(id: number): { x: number; y: number; z: number } | null {
    const vis = this.animals.get(id);
    if (!vis) return null;
    return { x: vis.x, y: vis.y, z: vis.z };
  }

  dispose(): void {
    this.truckGeo.dispose();
    this.truckMat.dispose();
    this.animalMat.dispose();
    this.rangerMat.dispose();
    this.ringGeo.dispose();
  }
}
