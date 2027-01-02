/** What one sees of a call: flames and smoke on a house, somebody waiting at the roadside, cars that flee and follow. Rules in shared/src/calls.ts. */
import * as THREE from "three";
import { cellCoords, cellHeight, cellIndex, cellToWorld, cityBuildingHeight, cityGroundY, inBounds, isRoad, type CityCall, type CityState } from "../../../shared/src/index.ts";
import { defaultAvatarForSeed } from "../ui/avatarConfig.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { fleetObject, fleetWheelRadius } from "./cityFleet.ts";
import { parkedTruck } from "./landCraft.ts";
import { readTruckKind, TRUCK_KIND } from "../walk/parkedTruck.ts";
import { BOAT_KIND } from "../walk/boatVisit.ts";
import { emptyBoat } from "./waterCraft.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { blueLights } from "./landCraft.ts";
import { poseSitting } from "./riderRig.ts";
import { softDotTexture } from "./softDot.ts";
import { PointPool } from "./surfWaves.ts";

export interface Facade { x: number; z: number; /** Out of the wall, towards the street. */ nx: number; nz: number; y: number; high: number; wide: number }

/** The side of a building that looks at the street. */
export function facadeOf(city: CityState, cell: number): Facade {
  const { x, y } = cellCoords(city, cell);
  const mid = cellToWorld(city, x, y);
  const [dx, dy] = ([[0, 1], [1, 0], [-1, 0], [0, -1]] as const).find(([ax, ay]) => inBounds(city, x + ax, y + ay) && isRoad(city, cellIndex(city, x + ax, y + ay))) ?? [0, 1];
  return { x: mid.x + dx * 3, z: mid.z + dy * 3, nx: dx, nz: dy, y: cellHeight(city, x, y), high: Math.max(3.4, cityBuildingHeight(city, cell)), wide: 5.2 };
}

/** Places of the flames on the wall: across −1 … 1, up 0 … 1. */
export const FLAMES: readonly (readonly [number, number])[] = [[-0.62, 0.3], [0.55, 0.42], [-0.05, 0.62], [-0.7, 0.86], [0.66, 0.92], [0.05, 1.02]];

export function flameAt(face: Facade, index: number, out = 0.35): { x: number; y: number; z: number } {
  const [u, v] = FLAMES[index]!;
  const back = v > 0.8 ? -1.2 : out;
  return { x: face.x - face.nz * u * face.wide * 0.5 + face.nx * back, y: face.y + face.high * v * 0.92, z: face.z + face.nx * u * face.wide * 0.5 + face.nz * back };
}

/** A tongue of fire: low and faceted like everything else, light at the foot, red at the tip. */
function flameShape(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const ring = (y: number, r: number, twist: number): [number, number, number][] => Array.from({ length: 6 }, (_, i) => { const a = ((i + twist) / 6) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const shell = (scale: number, high: number, tones: readonly number[]): void => {
    const rings = [ring(0, 0.34 * scale, 0), ring(0.34 * high, 0.52 * scale, 0.5), ring(0.86 * high, 0.34 * scale, 0), ring(1.35 * high, 0.14 * scale, 0.5), ring(1.75 * high, 0.001, 0)];
    for (let k = 0; k < rings.length - 1; k += 1) for (let i = 0; i < 6; i += 1) {
      const j = (i + 1) % 6;
      const [a, b, c, d] = [rings[k]![i]!, rings[k]![j]!, rings[k + 1]![i]!, rings[k + 1]![j]!];
      const [low, up] = [new THREE.Color(tones[k]!), new THREE.Color(tones[k + 1]!)];
      for (const [p, tone] of [[a, low], [c, up], [b, low], [b, low], [c, up], [d, up]] as const) { pos.push(...p); col.push(tone.r, tone.g, tone.b); }
    }
  };
  shell(1, 1, [0xf5b83a, 0xf0892e, 0xe8652d, 0xd9482c, 0xc23a24]);
  shell(0.58, 0.66, [0xfff2c4, 0xffdf85, 0xf9c750, 0xf5a93a, 0xf0892e]);
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  shape.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return shape;
}

interface Blaze { call: CityCall; face: Facade; group: THREE.Group; tongues: THREE.Mesh[]; size: number[]; light: THREE.Sprite; smoke: number }

/** Cars of a chase, the own ones and those of a friend. */
export interface ShownCar { x: number; z: number; yaw: number; /** 0 = the thief, 1 = police. */ kind: number }
interface Car { root: THREE.Group; model: THREE.Object3D; lamps: ReturnType<typeof blueLights> | null; kind: number; x: number; z: number; yaw: number; to: ShownCar }

export class CallLayer {
  readonly group = new THREE.Group();
  /** Strength per flame of the fire one is putting out right now, else as saved. */
  readonly own = new Map<number, number[]>();
  private readonly blazes = new Map<number, Blaze>();
  private readonly smoke = new PointPool(200, 8.5, 0.5, -0.9, 0.35, -50);
  readonly water = new PointPool(420, 0.42, 0.9, 9.8, 0, -50);
  readonly steam = new PointPool(90, 2.2, 0.5, -1.2, 1.2, -50);
  private readonly shape = flameShape();
  private readonly paint = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  private readonly glow = new THREE.SpriteMaterial({ map: softDotTexture(), color: 0xff8a30, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.3 });
  private patient: { id: number; root: THREE.Group } | null = null;
  private readonly cars = new Map<string, Car[]>();
  private spent = 0;
  private seen = "";

  constructor() {
    this.smoke.mat.color.setHex(0x6e6168);
    this.water.mat.color.setHex(0xbfeaf0);
    this.steam.mat.color.setHex(0xf6ebd9);
    this.group.add(this.smoke.points, this.water.points, this.steam.points);
  }

  update(city: CityState, dt: number, night: number): void {
    const list = city.progress?.calls?.list ?? [];
    this.spent += dt;
    const key = list.map((call) => call.id).join();
    if (key !== this.seen) {
      this.seen = key;
      this.sync(city, list);
    }
    for (const blaze of this.blazes.values()) this.burn(blaze, list.find((call) => call.id === blaze.call.id)?.left ?? 0, dt, night);
    this.smoke.update(dt);
    this.water.update(dt);
    this.steam.update(dt);
    for (const cars of this.cars.values()) for (const car of cars) this.roll(city, car, dt);
    if (this.patient) this.patient.root.rotation.y += Math.sin(this.spent * 2.2) * dt * 0.3;
  }

  private sync(city: CityState, list: readonly CityCall[]): void {
    for (const [id, blaze] of this.blazes) {
      if (list.some((call) => call.id === id)) continue;
      this.group.remove(blaze.group);
      this.blazes.delete(id);
      this.own.delete(id);
    }
    for (const call of list) {
      if (call.kind !== "fire" || this.blazes.has(call.id)) continue;
      const face = facadeOf(city, call.cell);
      const group = new THREE.Group();
      const tongues = FLAMES.map((_, i) => {
        const mesh = new THREE.Mesh(this.shape, this.paint);
        const at = flameAt(face, i);
        mesh.position.set(at.x, at.y, at.z);
        mesh.rotation.y = i * 1.7;
        group.add(mesh);
        return mesh;
      });
      const light = new THREE.Sprite(this.glow);
      light.position.set(face.x + face.nx, face.y + face.high * 0.6, face.z + face.nz);
      light.scale.setScalar(face.high + 12);
      group.add(light);
      this.group.add(group);
      this.blazes.set(call.id, { call, face, group, tongues, size: FLAMES.map(() => 0), light, smoke: 0 });
    }
    const waiting = list.find((call) => call.kind === "rescue");
    if (this.patient && this.patient.id !== waiting?.id) this.dropPatient();
    if (waiting && !this.patient) {
      const { x, y } = cellCoords(city, waiting.cell);
      const at = cellToWorld(city, x, y);
      const root = new THREE.Group();
      const rig = buildAvatarRig(defaultAvatarForSeed(`patient${waiting.id}`), { articulated: true });
      rig.scale.setScalar(0.95);
      poseSitting(rig, { foot: [0.13, 0.05, 0.66], hand: [0.2, 0.36, 0.3], bend: 0.2, kneesOut: 0.1 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.9, 40), new THREE.MeshBasicMaterial({ color: 0xd9482c, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.1;
      root.add(rig, ring);
      // Beside the lane, not in the middle of it
      const spot = patientSpot(city, waiting.cell);
      root.position.set(spot.x, cityGroundY(city, spot.x, spot.z) + 0.05, spot.z);
      root.rotation.y = Math.atan2(at.x - spot.x, at.z - spot.z);
      this.group.add(root);
      this.patient = { id: waiting.id, root };
    }
  }

  /** On board: nobody waits at the road any more. */
  dropPatient(): void {
    if (!this.patient) return;
    this.group.remove(this.patient.root);
    disposeObject3D(this.patient.root);
    this.patient.root.clear();
  }

  private burn(blaze: Blaze, left: number, dt: number, night: number): void {
    const own = this.own.get(blaze.call.id);
    let all = 0;
    blaze.tongues.forEach((mesh, i) => {
      const want = own ? own[i]! : Math.max(0, Math.min(1, (left / 100) * FLAMES.length - i));
      const size = (blaze.size[i] = blaze.size[i]! + (want - blaze.size[i]!) * Math.min(1, dt * 4));
      all += size;
      mesh.visible = size > 0.04;
      if (!mesh.visible) return;
      const t = this.spent * (6 + i * 0.7) + i * 2.1;
      const wide = size * (1.5 + (i % 3) * 0.3);
      mesh.scale.set(wide * (1 + Math.sin(t * 1.3) * 0.12), wide * (1.05 + Math.sin(t) * 0.16 + Math.sin(t * 2.3) * 0.08), wide * (1 + Math.cos(t * 1.1) * 0.12));
      mesh.rotation.z = Math.sin(t * 0.6) * 0.16;
      mesh.rotation.x = Math.cos(t * 0.5) * 0.12;
    });
    blaze.light.scale.setScalar((blaze.face.high + 12) * (0.5 + (0.5 * all) / FLAMES.length) * (1 + Math.sin(this.spent * 11) * 0.03));
    this.glow.opacity = 0.14 + night * 0.3;
    blaze.light.visible = all > 0.05;
    blaze.smoke += dt * all * 3;
    while (blaze.smoke > 1) {
      blaze.smoke -= 1;
      const { face } = blaze;
      this.smoke.emit(face.x + (Math.random() - 0.5) * 4, face.y + face.high * (0.7 + Math.random() * 0.4), face.z + (Math.random() - 0.5) * 4, 0.7 + Math.random() * 0.6, 2.2 + Math.random(), (Math.random() - 0.5) * 0.6, 6.5);
    }
  }

  /** Surface of the sea, for the boats of friends. */
  waterAt: (x: number, z: number) => number = () => 0;

  /** Cars of one chase; an empty list takes them away. */
  show(who: string, list: readonly ShownCar[]): void {
    const cars = this.cars.get(who) ?? [];
    while (cars.length > list.length) this.scrap(cars.pop()!);
    list.forEach((to, i) => {
      if (cars[i] && cars[i]!.kind !== to.kind) this.scrap(cars.splice(i, 1)[0]!);
      const car = cars[i];
      if (car) car.to = to;
      else cars.splice(i, 0, this.build(to));
    });
    if (cars.length > 0) this.cars.set(who, cars);
    else this.cars.delete(who);
  }

  /** Pickups of friends that stand somewhere. */
  trucks(): { x: number; z: number; yaw: number; bikes: number }[] {
    const out: { x: number; z: number; yaw: number; bikes: number }[] = [];
    for (const cars of this.cars.values()) for (const { to } of cars) {
      const truck = to.kind >= TRUCK_KIND ? readTruckKind(to.kind) : null;
      if (truck) out.push({ x: to.x, z: to.z, yaw: to.yaw, bikes: truck.bikes });
    }
    return out;
  }

  private build(to: ShownCar): Car {
    const root = new THREE.Group();
    if (to.kind === BOAT_KIND) {
      const model = emptyBoat();
      root.add(model);
      this.group.add(root);
      return { root, model, lamps: null, kind: to.kind, x: to.x, z: to.z, yaw: to.yaw, to };
    }
    const truck = to.kind >= TRUCK_KIND ? readTruckKind(to.kind) : null;
    if (truck) {
      const model = parkedTruck(truck.model, 0, truck.bikes, truck.open);
      root.add(model);
      this.group.add(root);
      return { root, model, lamps: null, kind: to.kind, x: to.x, z: to.z, yaw: to.yaw, to };
    }
    const model = fleetObject(to.kind === 1 ? "streife" : "sport", 0x5b4c58) ?? new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.3, 4.1).translate(0, 0.8, 0), new THREE.MeshStandardMaterial({ color: to.kind === 1 ? 0xf6ebd9 : 0x5b4c58 }));
    model.traverse((node) => { if ((node as THREE.Mesh).isMesh) node.castShadow = true; });
    root.add(model);
    const lamps = to.kind === 1 ? blueLights("streife") : null;
    if (lamps) root.add(lamps.group);
    this.group.add(root);
    return { root, model, lamps, kind: to.kind, x: to.x, z: to.z, yaw: to.yaw, to };
  }

  private scrap(car: Car): void {
    this.group.remove(car.root);
    car.lamps?.dispose();
    if (car.kind >= TRUCK_KIND) disposeObject3D(car.root);
  }

  private roll(city: CityState, car: Car, dt: number): void {
    const k = Math.min(1, dt * 14);
    const jump = Math.hypot(car.to.x - car.x, car.to.z - car.z) > 30;
    const [nx, nz] = jump ? [car.to.x, car.to.z] : [car.x + (car.to.x - car.x) * k, car.z + (car.to.z - car.z) * k];
    const moved = Math.hypot(nx - car.x, nz - car.z);
    [car.x, car.z] = [nx, nz];
    car.yaw += Math.atan2(Math.sin(car.to.yaw - car.yaw), Math.cos(car.to.yaw - car.yaw)) * k;
    if (car.kind === BOAT_KIND) {
      car.root.position.set(nx, this.waterAt(nx, nz), nz);
      car.root.rotation.set(Math.sin(this.spent * 1.1) * 0.025, car.yaw, Math.sin(this.spent * 1.4) * 0.04, "YXZ");
      return;
    }
    const [sx, sz] = [Math.sin(car.yaw) * 1.4, Math.cos(car.yaw) * 1.4];
    const [front, rear] = [cityGroundY(city, nx + sx, nz + sz), cityGroundY(city, nx - sx, nz - sz)];
    car.root.position.set(nx, (front + rear) / 2, nz);
    car.root.rotation.set(Math.atan2(rear - front, 2.8), car.yaw, 0, "YXZ");
    if (!jump) for (const node of car.model.children) if (node.userData.fleetWheel) node.rotation.x += moved / fleetWheelRadius(car.kind === 1 ? "streife" : "sport");
    car.lamps?.blink(this.spent);
  }
}

/** Where the injured person sits: at the edge of the road, by the houses. */
export function patientSpot(city: CityState, cell: number): { x: number; z: number } {
  const { x, y } = cellCoords(city, cell);
  const at = cellToWorld(city, x, y);
  const [dx, dy] = ([[0, 1], [1, 0], [-1, 0], [0, -1]] as const).find(([ax, ay]) => inBounds(city, x + ax, y + ay) && !isRoad(city, cellIndex(city, x + ax, y + ay))) ?? [0, 0];
  return { x: at.x + dx * 4.3, z: at.z + dy * 4.3 };
}
