import * as THREE from "three";
import {
  TRUCK_CELLS_PER_TICK,
  cellCoords,
  cellToWorld,
  cityGroundY,
  logisticsOf,
  type CargoKind,
  type CityState,
  type LogisticsTruck,
} from "../../../shared/src/index.ts";

interface TruckVisual {
  id: number;
  group: THREE.Group;
  hitbox: THREE.Mesh;
  cargoMeshes: Record<CargoKind, THREE.Mesh>;
  headlights: THREE.Mesh;
  taillights: THREE.Mesh;
  selectRing: THREE.Mesh;
  /** Smoothly interpolated step along current path. */
  visualStep: number;
  lastPathKey: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  truck: LogisticsTruck;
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

function boxPart(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number) {
  const geo = new THREE.BoxGeometry(sx, sy, sz);
  geo.translate(x, y, z);
  return { geo, color };
}

function cylPart(x: number, y: number, z: number, r: number, len: number, color: number, rotZ = 0, rotX = 0) {
  const geo = new THREE.CylinderGeometry(r, r, len, 8);
  if (rotZ) geo.rotateZ(rotZ);
  if (rotX) geo.rotateX(rotX);
  geo.translate(x, y, z);
  return { geo, color };
}

/** Truck faces +Z in local space. Clearly larger & taller than city sedans. */
function buildTruckBodyGeometry(): THREE.BufferGeometry {
  const parts = [
    // Chassis frame
    boxPart(0, 0.42, -0.1, 1.48, 0.24, 4.1, 0x3b3a36),
    // Flatbed deck (rear)
    boxPart(0, 0.6, -0.7, 1.58, 0.16, 2.65, 0x8e6b43),
    // Side rails on flatbed
    boxPart(-0.75, 0.78, -0.7, 0.08, 0.22, 2.65, 0x6f5130),
    boxPart(0.75, 0.78, -0.7, 0.08, 0.22, 2.65, 0x6f5130),
    boxPart(0, 0.78, -2.0, 1.58, 0.22, 0.08, 0x6f5130),
    // Cab (front, Parkschild forest green + cream roof)
    boxPart(0, 1.18, 1.25, 1.54, 1.22, 1.32, 0x265441),
    boxPart(0, 1.84, 1.22, 1.58, 0.14, 1.34, 0xf2e8cf),
    // Ochre stripe across cab
    boxPart(0, 0.92, 1.25, 1.58, 0.16, 1.35, 0xe2b15a),
    // Windshield & side windows
    boxPart(0, 1.36, 1.92, 1.32, 0.56, 0.06, 0x2c3e48),
    boxPart(-0.78, 1.36, 1.35, 0.05, 0.48, 0.78, 0x2c3e48),
    boxPart(0.78, 1.36, 1.35, 0.05, 0.48, 0.78, 0x2c3e48),
    // Front bumper & grille
    boxPart(0, 0.52, 1.98, 1.58, 0.22, 0.14, 0xc9c2b2),
    boxPart(0, 0.84, 1.93, 1.05, 0.34, 0.06, 0x454542),
    // 6 wheels (front axle + dual rear axles)
    cylPart(-0.78, 0.34, 1.35, 0.34, 0.26, 0x242321, Math.PI / 2),
    cylPart(0.78, 0.34, 1.35, 0.34, 0.26, 0x242321, Math.PI / 2),
    cylPart(-0.78, 0.34, -0.55, 0.34, 0.28, 0x242321, Math.PI / 2),
    cylPart(0.78, 0.34, -0.55, 0.34, 0.28, 0x242321, Math.PI / 2),
    cylPart(-0.78, 0.34, -1.45, 0.34, 0.28, 0x242321, Math.PI / 2),
    cylPart(0.78, 0.34, -1.45, 0.34, 0.28, 0x242321, Math.PI / 2),
  ];
  return mergeColored(parts);
}

function buildCargoGeometries(): Record<CargoKind, THREE.BufferGeometry> {
  // Wood: stacked timber logs with ochre straps
  const wood = mergeColored([
    cylPart(-0.36, 0.96, -0.7, 0.22, 2.35, 0x8e5c34, 0, Math.PI / 2),
    cylPart(0.0, 0.96, -0.7, 0.22, 2.35, 0x7c4f2b, 0, Math.PI / 2),
    cylPart(0.36, 0.96, -0.7, 0.22, 2.35, 0x98643a, 0, Math.PI / 2),
    cylPart(-0.18, 1.32, -0.7, 0.21, 2.3, 0xa56f42, 0, Math.PI / 2),
    cylPart(0.2, 1.32, -0.7, 0.21, 2.3, 0x875631, 0, Math.PI / 2),
    boxPart(0, 1.15, -0.1, 1.25, 0.85, 0.08, 0xe2b15a),
    boxPart(0, 1.15, -1.3, 1.25, 0.85, 0.08, 0xe2b15a),
  ]);

  // Steel: blue-grey metallic beams
  const steel = mergeColored([
    boxPart(-0.36, 0.92, -0.7, 0.32, 0.32, 2.35, 0x5c738a),
    boxPart(0.0, 0.92, -0.7, 0.32, 0.32, 2.35, 0x768fa8),
    boxPart(0.36, 0.92, -0.7, 0.32, 0.32, 2.35, 0x5c738a),
    boxPart(-0.18, 1.26, -0.7, 0.34, 0.3, 2.25, 0x8ca6be),
    boxPart(0.22, 1.26, -0.7, 0.34, 0.3, 2.25, 0x678099),
  ]);

  // Food: harvest crates with green & amber produce tops
  const food = mergeColored([
    boxPart(-0.36, 1.02, -0.1, 0.62, 0.64, 0.95, 0xc79553),
    boxPart(0.36, 1.02, -0.1, 0.62, 0.64, 0.95, 0xb88646),
    boxPart(-0.36, 1.02, -1.25, 0.62, 0.64, 0.95, 0xb88646),
    boxPart(0.36, 1.02, -1.25, 0.62, 0.64, 0.95, 0xc79553),
    boxPart(-0.36, 1.38, -0.1, 0.52, 0.14, 0.82, 0x6fa442),
    boxPart(0.36, 1.38, -0.1, 0.52, 0.14, 0.82, 0xe29838),
    boxPart(-0.36, 1.38, -1.25, 0.52, 0.14, 0.82, 0xd8563a),
    boxPart(0.36, 1.38, -1.25, 0.52, 0.14, 0.82, 0x7ab04a),
  ]);

  // Goods: covered terracotta & cream cargo tarp box
  const goods = mergeColored([
    boxPart(0, 1.28, -0.7, 1.46, 1.18, 2.45, 0xc9683b),
    boxPart(0, 1.88, -0.7, 1.48, 0.12, 2.48, 0xf2e8cf),
    boxPart(0, 1.28, -0.7, 1.5, 0.22, 2.47, 0xe2b15a),
  ]);

  return { wood, steel, food, goods };
}

function buildHeadlightGeometry(): THREE.BufferGeometry {
  return mergeColored([
    boxPart(-0.52, 0.78, 1.98, 0.24, 0.18, 0.08, 0xfff4c2),
    boxPart(0.52, 0.78, 1.98, 0.24, 0.18, 0.08, 0xfff4c2),
  ]);
}

function buildTaillightGeometry(): THREE.BufferGeometry {
  return mergeColored([
    boxPart(-0.58, 0.58, -2.06, 0.22, 0.16, 0.08, 0xff3b2f),
    boxPart(0.58, 0.58, -2.06, 0.22, 0.16, 0.08, 0xff3b2f),
  ]);
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class TruckLayer {
  private readonly root = new THREE.Group();
  private readonly bodyGeo = buildTruckBodyGeometry();
  private readonly cargoGeos = buildCargoGeometries();
  private readonly headGeo = buildHeadlightGeometry();
  private readonly tailGeo = buildTaillightGeometry();
  private readonly hitGeo = new THREE.BoxGeometry(3.6, 3.2, 5.2);
  private readonly ringGeo = new THREE.RingGeometry(1.85, 2.35, 24);

  private readonly bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly cargoMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly headMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly tailMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly hitMat = new THREE.MeshBasicMaterial({ visible: false });
  private readonly ringMat = new THREE.MeshBasicMaterial({
    color: 0xe2b15a,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });

  private readonly visuals = new Map<number, TruckVisual>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly tmpVec = new THREE.Vector3();
  private city: CityState | null = null;
  private selectedTruckId: number | null = null;
  private nightFactor = 0;

  constructor(scene: THREE.Scene) {
    this.ringGeo.rotateX(-Math.PI / 2);
    this.root.name = "logistics-trucks";
    scene.add(this.root);
  }

  setSelectedTruck(id: number | null): void {
    this.selectedTruckId = id;
    for (const v of this.visuals.values()) {
      v.selectRing.visible = id !== null && v.id === id;
    }
  }

  setNight(night: number): void {
    this.nightFactor = night;
    const on = night > 0.18;
    for (const v of this.visuals.values()) {
      v.headlights.visible = on;
      v.taillights.visible = on;
    }
  }

  sync(city: CityState): void {
    this.city = city;
    const trucks = logisticsOf(city).trucks;
    const seen = new Set<number>();

    for (const truck of trucks) {
      seen.add(truck.id);
      const pathKey = `${truck.phase}:${truck.path.length}:${truck.path[0] ?? -1}:${truck.path[truck.path.length - 1] ?? -1}`;
      let vis = this.visuals.get(truck.id);
      if (!vis) {
        vis = this.createVisual(truck, pathKey);
        this.visuals.set(truck.id, vis);
        this.root.add(vis.group);
      } else {
        vis.truck = truck;
        if (vis.lastPathKey !== pathKey) {
          vis.lastPathKey = pathKey;
          vis.visualStep = truck.step;
        }
      }
      // Show matching cargo mesh only when loaded (amount > 0)
      const loaded = truck.amount > 0;
      for (const kind of ["wood", "steel", "food", "goods"] as CargoKind[]) {
        vis.cargoMeshes[kind].visible = loaded && truck.cargo === kind;
      }
      vis.selectRing.visible = this.selectedTruckId === truck.id;
    }

    for (const [id, vis] of this.visuals) {
      if (!seen.has(id)) {
        this.root.remove(vis.group);
        this.visuals.delete(id);
      }
    }
  }

  private createVisual(truck: LogisticsTruck, pathKey: string): TruckVisual {
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.bodyGeo, this.bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const cargoMeshes: Record<CargoKind, THREE.Mesh> = {
      wood: new THREE.Mesh(this.cargoGeos.wood, this.cargoMat),
      steel: new THREE.Mesh(this.cargoGeos.steel, this.cargoMat),
      food: new THREE.Mesh(this.cargoGeos.food, this.cargoMat),
      goods: new THREE.Mesh(this.cargoGeos.goods, this.cargoMat),
    };
    for (const mesh of Object.values(cargoMeshes)) {
      mesh.castShadow = true;
      mesh.visible = false;
      group.add(mesh);
    }

    const headlights = new THREE.Mesh(this.headGeo, this.headMat);
    headlights.visible = this.nightFactor > 0.18;
    group.add(headlights);

    const taillights = new THREE.Mesh(this.tailGeo, this.tailMat);
    taillights.visible = this.nightFactor > 0.18;
    group.add(taillights);

    const selectRing = new THREE.Mesh(this.ringGeo, this.ringMat);
    selectRing.position.y = 0.14;
    selectRing.visible = this.selectedTruckId === truck.id;
    group.add(selectRing);

    const hitbox = new THREE.Mesh(this.hitGeo, this.hitMat);
    hitbox.position.set(0, 1.4, 0);
    hitbox.userData.truckId = truck.id;
    group.add(hitbox);

    return {
      id: truck.id,
      group,
      hitbox,
      cargoMeshes,
      headlights,
      taillights,
      selectRing,
      visualStep: truck.step,
      lastPathKey: pathKey,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      truck,
    };
  }

  paint(dt: number, timeSec: number): void {
    const city = this.city;
    if (!city || this.visuals.size === 0) return;

    const clampedDt = Math.min(0.1, Math.max(0, dt));
    for (const vis of this.visuals.values()) {
      const path = vis.truck.path;
      if (path.length === 0) {
        vis.group.visible = false;
        continue;
      }
      vis.group.visible = true;
      const maxStep = Math.max(0, path.length - 1);
      // Smoothly interpolate towards sim step (and gently advance between ticks)
      const target = Math.min(maxStep, vis.truck.step);
      const diff = target - vis.visualStep;
      if (Math.abs(diff) > 3) {
        vis.visualStep = target;
      } else {
        vis.visualStep = Math.min(maxStep, vis.visualStep + diff * Math.min(1, clampedDt * 6.5) + TRUCK_CELLS_PER_TICK * clampedDt * 0.35);
        if (vis.visualStep > Math.min(maxStep, target + 0.85)) vis.visualStep = Math.min(maxStep, target + 0.85);
      }

      const i0 = Math.min(maxStep, Math.floor(vis.visualStep));
      const i1 = Math.min(maxStep, i0 + 1);
      const frac = vis.visualStep - i0;

      const c0 = cellCoords(city, path[i0]);
      const c1 = cellCoords(city, path[i1]);
      const w0 = cellToWorld(city, c0.x, c0.y);
      const w1 = cellToWorld(city, c1.x, c1.y);

      const dx = w1.x - w0.x;
      const dz = w1.z - w0.z;
      const len = Math.hypot(dx, dz);
      let targetYaw = vis.yaw;
      let laneX = 0;
      let laneZ = 0;
      if (len > 0.01) {
        targetYaw = Math.atan2(dx, dz);
        // Right-hand lane offset (~1.45 world units)
        laneX = (-dz / len) * 1.45;
        laneZ = (dx / len) * 1.45;
      }

      const x = w0.x + dx * frac + laneX;
      const z = w0.z + dz * frac + laneZ;
      const y0 = cityGroundY(city, w0.x, w0.z);
      const y1 = cityGroundY(city, w1.x, w1.z);
      const baseY = y0 + (y1 - y0) * frac;
      const bounce = Math.sin(timeSec * 14 + vis.id * 1.7) * 0.03;

      vis.yaw = lerpAngle(vis.yaw, targetYaw, Math.min(1, clampedDt * 12));
      vis.x = x;
      vis.y = baseY + 0.22;
      vis.z = z;
      vis.group.position.set(x, vis.y + bounce, z);
      vis.group.rotation.y = vis.yaw;

      if (vis.selectRing.visible) {
        const pulse = 1 + Math.sin(timeSec * 5) * 0.08;
        vis.selectRing.scale.set(pulse, 1, pulse);
      }
    }
  }

  /** Generous touch + desktop picking: 3D hitbox raycast + screen-space NDC proximity fallback. */
  pickTruck(camera: THREE.Camera, ndcX: number, ndcY: number, isTouch = false): LogisticsTruck | null {
    if (this.visuals.size === 0) return null;
    const hitboxes: THREE.Mesh[] = [];
    for (const v of this.visuals.values()) {
      if (v.group.visible) hitboxes.push(v.hitbox);
    }
    this.ndc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.ndc, camera);
    const hits = this.raycaster.intersectObjects(hitboxes, false);
    if (hits.length > 0) {
      const id = hits[0].object.userData.truckId as number | undefined;
      if (id !== undefined) return this.visuals.get(id)?.truck ?? null;
    }

    // Screen-space fallback so tapping moving trucks on 375x812 touchscreens always succeeds
    let best: LogisticsTruck | null = null;
    let bestDist = isTouch ? 0.11 : 0.075;
    for (const v of this.visuals.values()) {
      if (!v.group.visible) continue;
      this.tmpVec.set(v.x, v.y + 1.1, v.z).project(camera);
      if (this.tmpVec.z >= 1) continue;
      const d = Math.hypot(this.tmpVec.x - ndcX, this.tmpVec.y - ndcY);
      if (d < bestDist) {
        bestDist = d;
        best = v.truck;
      }
    }
    return best;
  }

  truckWorldPos(id: number): { x: number; y: number; z: number } | null {
    const v = this.visuals.get(id);
    if (!v || !v.group.visible) return null;
    return { x: v.x, y: v.y, z: v.z };
  }

  /** Helper for automated playtests: screen coordinates of the most central visible truck. */
  firstTruckScreen(camera: THREE.Camera, width: number, height: number): { x: number; y: number; id: number } | null {
    let best: { x: number; y: number; id: number } | null = null;
    let bestScore = Infinity;
    for (const v of this.visuals.values()) {
      if (!v.group.visible) continue;
      this.tmpVec.set(v.x, v.y + 1.1, v.z).project(camera);
      if (Math.abs(this.tmpVec.x) > 0.85 || Math.abs(this.tmpVec.y) > 0.75 || this.tmpVec.z >= 1) continue;
      const score = Math.hypot(this.tmpVec.x, this.tmpVec.y);
      if (score < bestScore) {
        bestScore = score;
        best = {
          x: ((this.tmpVec.x + 1) / 2) * width,
          y: ((1 - this.tmpVec.y) / 2) * height,
          id: v.id,
        };
      }
    }
    return best;
  }

  truckCount(): number {
    return this.visuals.size;
  }

  dispose(): void {
    this.bodyGeo.dispose();
    for (const g of Object.values(this.cargoGeos)) g.dispose();
    this.headGeo.dispose();
    this.tailGeo.dispose();
    this.hitGeo.dispose();
    this.ringGeo.dispose();
    this.bodyMat.dispose();
    this.cargoMat.dispose();
    this.headMat.dispose();
    this.tailMat.dispose();
    this.hitMat.dispose();
    this.ringMat.dispose();
  }
}
