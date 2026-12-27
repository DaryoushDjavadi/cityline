import { HUE, Yard, type P3 } from "./shipyard.ts";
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
  headlightBeams: THREE.Mesh;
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

/** Laster der Spedition, vorn ist +Z: petrolfarbenes Führerhaus, Holzpritsche, deutlich größer als die Autos. */
export function buildTruckBodyGeometry(): THREE.BufferGeometry {
  const y = new Yard();
  // Rahmen, Tank, Werkzeugkiste, Schmutzfänger
  y.box([0, 0.44, -0.1], [0.96, 0.2, 4.1], HUE.plum).cyl([-0.66, 0.44, 0.22], 0.17, 0.62, HUE.steel, [Math.PI / 2, 0, 0], 10).box([0.66, 0.44, 0.22], [0.26, 0.28, 0.56], HUE.brick);
  for (const x of [-0.72, 0.72]) y.box([x, 0.32, -2.02], [0.34, 0.3, 0.04], HUE.plumDark).box([x, 0.44, -2.045], [0.12, 0.06, 0.01], HUE.cream);
  // Pritsche mit Bohlen, Bordwänden aus zwei Latten und Eisenwinkeln
  for (let i = 0; i < 7; i += 1) y.box([-0.7 + i * 0.234, 0.62, -0.7], [0.222, 0.12, 2.7], i % 2 ? HUE.wood : 0xb98049);
  for (const side of [-1, 1]) {
    for (const h of [0.76, 0.9]) y.box([side * 0.79, h, -0.7], [0.06, 0.11, 2.72], h > 0.8 ? HUE.wood : HUE.woodDark);
    for (const z of [-1.98, -1.1, -0.3, 0.56]) y.box([side * 0.815, 0.81, z], [0.05, 0.32, 0.08], HUE.plum);
  }
  for (const h of [0.76, 0.9]) y.box([0, h, -2.04], [1.6, 0.11, 0.06], h > 0.8 ? HUE.wood : HUE.woodDark);
  for (let i = 0; i < 4; i += 1) y.box([0, 0.78 + i * 0.22, 0.6], [1.58, 0.18, 0.06], i % 2 ? HUE.wood : HUE.woodDark);
  for (const x of [-0.72, 0.72]) y.box([x, 1.12, 0.6], [0.08, 0.96, 0.09], HUE.plum);
  // Führerhaus mit schräger Front, heller Bauchbinde und Dach
  y.prism([[0.68, 0.56], [2.14, 0.56], [2.12, 1.14], [1.94, 1.84], [0.68, 1.84]], (h) => (h > 1.14 ? 0.78 - (h - 1.14) * 0.07 : 0.78), HUE.teal);
  y.box([0, 0.98, 1.4], [1.585, 0.1, 1.48], HUE.cream).box([0, 0.9, 1.4], [1.58, 0.045, 1.475], HUE.yellow);
  y.block([0, 1.83, 1.32], [1.56, 0.13, 1.36], HUE.cream, 0.05).prism([[0.76, 1.94], [1.66, 1.94], [0.86, 2.2], [0.76, 2.2]], () => 0.56, HUE.teal);
  y.box([0, 1.84, 2.02], [1.5, 0.05, 0.22], HUE.cream, [0.25, 0, 0]);
  const front = (x: number, h: number): P3 => [x, h, 2.13 - ((h - 1.14) / 0.7) * 0.18 + 0.008];
  y.quad(front(-0.68, 1.18), front(0.68, 1.18), front(0.64, 1.78), front(-0.64, 1.78), HUE.glass);
  y.bar(front(0, 1.16), front(0, 1.8), 0.02, HUE.cream).bar(front(-0.7, 1.17), front(0.7, 1.17), 0.022, HUE.cream);
  for (const x of [-0.3, 0.34]) y.bar(front(x, 1.2), front(x + 0.24, 1.38), 0.012, HUE.plumDark, 3);
  for (const side of [-1, 1]) {
    const w = (h: number): number => side * (0.786 - (h - 1.14) * 0.07);
    const pts: P3[] = [[w(1.2), 1.2, 1.0], [w(1.2), 1.2, 1.98], [w(1.74), 1.74, 1.84], [w(1.74), 1.74, 1.0]];
    if (side > 0) y.quad(pts[1]!, pts[0]!, pts[3]!, pts[2]!, HUE.glass);
    else y.quad(pts[0]!, pts[1]!, pts[2]!, pts[3]!, HUE.glass);
    y.bar(pts[0]!, pts[1]!, 0.02, HUE.cream).bar(pts[1]!, pts[2]!, 0.02, HUE.cream).bar(pts[2]!, pts[3]!, 0.02, HUE.cream).bar(pts[3]!, pts[0]!, 0.02, HUE.cream);
    y.box([side * 0.79, 1.08, 1.08], [0.02, 0.035, 0.14], HUE.steel).box([side * 0.8, 0.5, 0.84], [0.1, 0.04, 0.24], HUE.plum);
    y.bar([side * 0.76, 1.66, 1.98], [side * 0.93, 1.62, 2.04], 0.016, HUE.plum).box([side * 0.94, 1.46, 2.04], [0.05, 0.36, 0.15], HUE.plum).box([side * 0.94, 1.46, 1.96], [0.035, 0.3, 0.01], HUE.glass);
    y.cyl([side * 0.24, 2.0, 1.76], 0.035, 0.3, HUE.yellow, [Math.PI / 2, 0, 0], 7, 0.06);
    // Radläufe und Räder
    for (const [z, wide] of [[1.36, 0.24], [-0.55, 0.28], [-1.45, 0.28]] as const) {
      y.cyl([side * 0.8, 0.34, z], 0.34, wide, HUE.plumDark, [0, 0, Math.PI / 2], 12).cyl([side * 0.8, 0.34, z], 0.19, wide + 0.03, HUE.cream, [0, 0, Math.PI / 2], 8).cyl([side * 0.8, 0.34, z], 0.08, wide + 0.07, HUE.brick, [0, 0, Math.PI / 2], 6);
    }
    for (let i = 0; i < 4; i += 1) {
      const at = (k: number): readonly [number, number] => [0.36 + Math.sin((k * Math.PI) / 4) * 0.42, 1.36 + Math.cos((k * Math.PI) / 4) * 0.42];
      const [[h0, z0], [h1, z1]] = [at(i), at(i + 1)];
      y.bar([side * 0.8, h0, z0], [side * 0.8, h1, z1], 0.055, HUE.plum);
    }
    y.box([side * 0.8, 0.71, -1.0], [0.3, 0.04, 1.7], HUE.plum);
  }
  y.cyl([-0.66, 1.5, 0.52], 0.055, 1.3, HUE.steel, undefined, 8).cyl([-0.66, 2.18, 0.49], 0.05, 0.14, HUE.plum, [-0.4, 0, 0], 7);
  // Front: Stoßstange, Kühlergrill, Nummernschild
  y.block([0, 0.4, 2.12], [1.64, 0.24, 0.24], HUE.cream, 0.05).box([0, 0.51, 2.245], [0.42, 0.11, 0.01], HUE.white).box([0, 0.51, 2.25], [0.3, 0.04, 0.01], HUE.plum);
  y.box([0, 0.78, 2.15], [0.8, 0.26, 0.04], HUE.plum);
  for (let i = 0; i < 4; i += 1) y.box([0, 0.69 + i * 0.062, 2.175], [0.74, 0.026, 0.02], HUE.steel);
  return y.done();
}

export function buildCargoGeometries(): Record<CargoKind, THREE.BufferGeometry> {
  const cutGrain = 0xecd2a0;
  const logSpecs: [number, number, number, number][] = [
    [-0.4, 0.94, 0.2, 0x8a5831],
    [0.0, 0.94, 0.2, 0x774a28],
    [0.4, 0.94, 0.2, 0x966238],
    [-0.22, 1.3, 0.19, 0xa26c3f],
    [0.22, 1.3, 0.19, 0x82532e],
    [0.0, 1.62, 0.18, 0x98643a],
  ];
  const woodParts: { geo: THREE.BufferGeometry; color: number }[] = [];
  for (const [lx, ly, r, bark] of logSpecs) {
    woodParts.push(cylPart(lx, ly, -0.72, r, 2.5, bark, 0, Math.PI / 2));
    woodParts.push(cylPart(lx, ly, -0.72, r * 0.78, 2.55, cutGrain, 0, Math.PI / 2));
  }
  for (const sz of [-0.08, -1.38]) {
    woodParts.push(boxPart(-0.68, 1.24, sz, 0.08, 0.96, 0.08, 0x5b4c58));
    woodParts.push(boxPart(0.68, 1.24, sz, 0.08, 0.96, 0.08, 0x5b4c58));
    woodParts.push(boxPart(0, 1.24, sz, 1.36, 0.88, 0.06, 0xe2b15a));
  }
  const wood = mergeColored(woodParts);

  const steelParts: { geo: THREE.BufferGeometry; color: number }[] = [];
  for (const bx of [-0.38, 0.38]) {
    steelParts.push(boxPart(bx, 0.82, -0.72, 0.34, 0.08, 2.48, 0xb9c4bd));
    steelParts.push(boxPart(bx, 1.0, -0.72, 0.1, 0.28, 2.48, 0x8a9a96));
    steelParts.push(boxPart(bx, 1.18, -0.72, 0.34, 0.08, 2.48, 0xcdd5cc));
  }
  for (const cz of [-0.15, -1.25]) {
    steelParts.push(cylPart(0, 1.46, cz, 0.44, 0.92, 0x9fb0aa, Math.PI / 2));
    steelParts.push(cylPart(0, 1.46, cz, 0.19, 0.96, 0x5b4c58, Math.PI / 2));
    steelParts.push(boxPart(0, 1.46, cz, 0.1, 0.92, 0.92, 0x6b5a66));
  }
  const steel = mergeColored(steelParts);

  // Marktware: Holzsteigen voll Obst und Gemüse, dahinter Säcke und ein Fass
  const f = new Yard();
  const fruit = [HUE.brick, HUE.orange, HUE.leaf, HUE.yellow, 0xc2466a, HUE.leaf];
  [[-0.4, 0.2], [0.36, 0.2], [-0.4, -0.5], [0.36, -0.5], [-0.4, -1.2], [0.36, -1.2]].forEach(([x, z], i) => {
    const y0 = 0.68 + (i % 3 === 0 ? 0.3 : 0);
    if (y0 > 0.7) f.block([x!, 0.68, z!], [0.66, 0.3, 0.6], HUE.woodDark, 0.02);
    for (const h of [0.07, 0.21]) {
      for (const side of [-1, 1]) f.box([x! + side * 0.32, y0 + h, z!], [0.03, 0.11, 0.62], HUE.wood).box([x!, y0 + h, z! + side * 0.3], [0.66, 0.11, 0.03], HUE.wood);
    }
    f.box([x!, y0 + 0.14, z!], [0.6, 0.2, 0.56], HUE.woodDark);
    for (let k = 0; k < 9; k += 1) f.ball([x! + ((k % 3) - 1) * 0.19, y0 + 0.27 + (k === 4 ? 0.07 : 0), z! + (Math.floor(k / 3) - 1) * 0.17], 0.105, fruit[i]!);
  });
  f.ball([-0.4, 0.86, -1.76], [0.3, 0.24, 0.2], HUE.rope).ball([0.0, 0.84, -1.78], [0.24, 0.22, 0.19], 0xcdb37e);
  f.cyl([0.46, 0.96, -1.76], 0.2, 0.52, HUE.wood, undefined, 10).cyl([0.46, 0.84, -1.76], 0.212, 0.05, HUE.plum, undefined, 10).cyl([0.46, 1.08, -1.76], 0.212, 0.05, HUE.plum, undefined, 10);
  const food = f.done();

  // Stückgut: Pakete mit Klebeband, eine Plane mit Spanngurten, Kiste mit Eckleisten
  const g = new Yard();
  const parcel = (x: number, y0: number, z: number, w: number, h: number, d: number, color: number, tape: number): void => {
    g.block([x, y0, z], [w, h, d], color, 0.03).box([x, y0 + h / 2, z], [0.09, h + 0.012, d + 0.012], tape).box([x + w * 0.3, y0 + h * 0.62, z + d / 2 + 0.004], [w * 0.22, h * 0.2, 0.01], HUE.white);
  };
  parcel(-0.38, 0.68, 0.18, 0.7, 0.66, 0.78, 0xd2a164, HUE.brick);
  parcel(0.38, 0.68, 0.18, 0.68, 0.5, 0.78, HUE.cream, HUE.teal);
  parcel(0.36, 1.18, 0.14, 0.5, 0.36, 0.56, HUE.yellow, HUE.brick);
  parcel(-0.36, 1.34, 0.2, 0.44, 0.28, 0.5, HUE.teal, HUE.cream);
  g.block([0, 0.68, -0.86], [1.42, 0.78, 1.02], HUE.brick, 0.14);
  for (const z of [-1.14, -0.58]) g.box([0, 1.08, z], [1.45, 0.8, 0.06], HUE.cream);
  g.block([-0.34, 0.68, -1.68], [0.72, 0.56, 0.52], HUE.wood, 0.02);
  for (const x of [-0.68, 0]) g.box([x, 0.96, -1.95], [0.07, 0.56, 0.03], HUE.woodDark);
  for (const h of [0.74, 1.18]) g.box([-0.34, h, -1.95], [0.72, 0.07, 0.03], HUE.woodDark);
  for (const x of [0.28, 0.58]) g.cyl([x, 0.94, -1.68], 0.15, 0.52, HUE.teal, undefined, 10).cyl([x, 1.02, -1.68], 0.157, 0.05, HUE.yellow, undefined, 10);
  const goods = g.done();

  return { wood, steel, food, goods };
}

function buildHeadlightGeometry(): THREE.BufferGeometry {
  return mergeColored([
    boxPart(-0.56, 0.78, 2.2, 0.24, 0.18, 0.08, 0xfff6c8),
    boxPart(0.56, 0.78, 2.2, 0.24, 0.18, 0.08, 0xfff6c8),
    boxPart(-0.46, 1.94, 1.88, 0.14, 0.08, 0.08, 0xffb83c),
    boxPart(0.46, 1.94, 1.88, 0.14, 0.08, 0.08, 0xffb83c),
  ]);
}

function buildHeadlightBeamGeometry(): THREE.BufferGeometry {
  const left = new THREE.ConeGeometry(0.95, 3.6, 8, 1, true);
  left.rotateX(-Math.PI / 2);
  left.scale(1, 0.22, 1);
  left.translate(-0.56, 0.32, 4.05);
  const right = new THREE.ConeGeometry(0.95, 3.6, 8, 1, true);
  right.rotateX(-Math.PI / 2);
  right.scale(1, 0.22, 1);
  right.translate(0.56, 0.32, 4.05);
  return mergeColored([
    { geo: left, color: 0xffe8a6 },
    { geo: right, color: 0xffe8a6 },
  ]);
}

function buildTaillightGeometry(): THREE.BufferGeometry {
  return mergeColored([
    boxPart(-0.62, 0.56, -2.08, 0.24, 0.16, 0.08, 0xff3b2f),
    boxPart(0.62, 0.56, -2.08, 0.24, 0.16, 0.08, 0xff3b2f),
    boxPart(-0.76, 0.56, -2.06, 0.08, 0.12, 0.08, 0xffa832),
    boxPart(0.76, 0.56, -2.06, 0.08, 0.12, 0.08, 0xffa832),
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
  private readonly beamGeo = buildHeadlightBeamGeometry();
  private readonly tailGeo = buildTaillightGeometry();
  private readonly hitGeo = new THREE.BoxGeometry(3.6, 3.2, 5.2);
  private readonly ringGeo = new THREE.RingGeometry(1.85, 2.35, 24);

  private readonly bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly cargoMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly headMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly beamMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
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
    this.beamMat.opacity = on ? Math.min(0.28, (night - 0.15) * 0.34) : 0;
    for (const v of this.visuals.values()) {
      v.headlights.visible = on;
      v.headlightBeams.visible = on;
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

    const headlightBeams = new THREE.Mesh(this.beamGeo, this.beamMat);
    headlightBeams.visible = this.nightFactor > 0.18;
    group.add(headlightBeams);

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
      headlightBeams,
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
