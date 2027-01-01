/** Cable parks on the water: masts, rope, dock, carriers, and the guests who ride and wait. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CABLE_HEIGHT, CABLE_LINE, CABLE_SPEEDS, cableCarriers, cablePath, cableStart, cableTrade, pathNear, pathPoint, type BoatRoute, type CityState, type SmoothPath } from "../../../shared/src/index.ts";
import { WAKE_WATER_Y } from "../walk/wakeboardBoat.ts";
import { buildWakeboardRiderRig } from "../walk/wakeboardRide.ts";
import { defaultAvatarForSeed } from "../ui/avatarConfig.ts";
import { DOCK_SIDE, DOCK_TOP } from "../wake/dock.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { STYLE } from "./modelStyle.ts";
import { bakeFigure } from "./skiLiftModels.ts";

const LOOKS = 4;
const ROOM = 40;
const FAR = 520;

interface Park {
  route: BoatRoute;
  path: SmoothPath;
  start: number;
  /** 1 = the dock lies on the (cos, -sin) side of the rope. */
  side: 1 | -1;
  group: THREE.Group;
  phase: number;
  gap: number;
  /** Laps left of whoever hangs on each carrier, 0 = empty. */
  laps: number[];
  passed: number[];
  riding: number;
  waiting: number;
}

function part(raw: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const geo = raw.index ? raw.toNonIndexed() : raw;
  geo.deleteAttribute("uv");
  const c = new THREE.Color(color);
  geo.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: geo.attributes.position!.count }, () => [c.r, c.g, c.b]).flat(), 3));
  return geo;
}

const spread = (v: number, length: number): number => ((v % length) + length) % length;

/** Towards the middle of the park: there the dock has room and nobody is pulled through it. */
function dockSide(points: readonly number[], path: SmoothPath, start: number): 1 | -1 {
  const n = points.length / 2;
  let [mx, mz] = [0, 0];
  for (let i = 0; i < n; i += 1) [mx, mz] = [mx + points[i * 2]! / n, mz + points[i * 2 + 1]! / n];
  const at = pathPoint(path, start);
  return (mx - at.x) * Math.cos(at.yaw) - (mz - at.z) * Math.sin(at.yaw) >= 0 ? 1 : -1;
}

/** Where the rider stands, signed metres beside the rope. */
export const dockOffset = (points: readonly number[]): number => dockSide(points, cablePath(points), cableStart(points)) * DOCK_SIDE;

function frame(points: readonly number[]): THREE.BufferGeometry {
  const path = cablePath(points);
  const parts: THREE.BufferGeometry[] = [];
  const top = CABLE_HEIGHT + 4.2;
  const bar = (from: readonly number[], to: readonly number[], thick: number, thin: number, color: number): void => {
    const [dx, dy, dz] = [to[0]! - from[0]!, to[1]! - from[1]!, to[2]! - from[2]!];
    const len = Math.hypot(dx, dy, dz);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).divideScalar(len));
    parts.push(part(new THREE.CylinderGeometry(thin, thick, len, thick > 0.1 ? 8 : 4).applyQuaternion(turn).translate(from[0]! + dx / 2, from[1]! + dy / 2, from[2]! + dz / 2), color));
  };
  path.marks.forEach((mark, i) => {
    const [x, z] = [points[i * 2]!, points[i * 2 + 1]!];
    const at = pathPoint(path, mark);
    const far = Math.max(0.5, Math.hypot(at.x - x, at.z - z));
    // Towards the rope; the mast leans back from it and is held by two stays
    const [dx, dz] = [(at.x - x) / far, (at.z - z) / far];
    const head = [x - dx * 4.6, top, z - dz * 4.6];
    const wheel = [at.x - dx * 0.8, CABLE_HEIGHT + 0.12, at.z - dz * 0.8];
    parts.push(
      part(new THREE.CylinderGeometry(1.5, 1.7, 0.7, 12).translate(x, 0.25, z), STYLE.plum),
      part(new THREE.CylinderGeometry(1.52, 1.52, 0.2, 12).translate(x, 0.45, z), STYLE.yellow),
      part(new THREE.CylinderGeometry(0.85, 0.85, 0.18, 14).translate(wheel[0]!, wheel[1]!, wheel[2]!), STYLE.brick),
    );
    bar([x, 0.3, z], head, 0.36, 0.2, STYLE.teal);
    for (const s of [-1, 1]) {
      const foot = [x - dx * 11 - dz * s * 5, 0.2, z - dz * 11 + dx * s * 5];
      bar(head, foot, 0.05, 0.05, STYLE.plum);
      parts.push(part(new THREE.SphereGeometry(0.55, 8, 6).translate(foot[0]!, 0.15, foot[2]!), STYLE.brick));
      bar(head, [wheel[0]! - dz * s * 0.7, wheel[1]!, wheel[2]! + dx * s * 0.7], 0.05, 0.05, STYLE.plum);
    }
    bar([x - dx * 2.6, top * 0.58, z - dz * 2.6], wheel, 0.05, 0.05, STYLE.plum);
  });
  // The rope: two flat bands crossed, seen from every side
  const pos: number[] = [];
  const n = path.x.length;
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    for (const flat of [true, false]) {
      const at = (k: number, d: number): number[] => flat
        ? [path.x[k]! + Math.cos(path.yaw[k]!) * d, CABLE_HEIGHT, path.z[k]! - Math.sin(path.yaw[k]!) * d]
        : [path.x[k]!, CABLE_HEIGHT + d, path.z[k]!];
      const [a, b, c, d] = [at(i, -0.07), at(i, 0.07), at(j, 0.07), at(j, -0.07)];
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  const rope = new THREE.BufferGeometry();
  rope.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  rope.computeVertexNormals();
  parts.push(part(rope, STYLE.plum));
  // Dock with a small hut
  const at = pathPoint(path, cableStart(points));
  const side = dockSide(points, path, cableStart(points));
  const dock = mergeGeometries([
    part(new THREE.BoxGeometry(5.4, 0.3, 15).translate(side * 5.6, DOCK_TOP - 0.15, -4), STYLE.cream),
    part(new THREE.BoxGeometry(0.3, 0.34, 15).translate(side * 2.95, DOCK_TOP - 0.15, -4), STYLE.yellow),
    ...[-10, -4, 2].flatMap((z) => [3.6, 7.6].map((x) => part(new THREE.CylinderGeometry(0.3, 0.3, 1.1, 8).translate(side * x, 0, z), STYLE.plum))),
    part(new THREE.BoxGeometry(2.4, 2.3, 3).translate(side * 6.9, DOCK_TOP + 1.15, -9), STYLE.brick),
    part(new THREE.BoxGeometry(3, 0.25, 3.7).translate(side * 6.9, DOCK_TOP + 2.4, -9), STYLE.teal),
    part(new THREE.BoxGeometry(0.1, 0.9, 1.6).translate(side * 5.66, DOCK_TOP + 1.4, -9), STYLE.cream),
  ])!;
  parts.push(dock.rotateY(at.yaw).translate(at.x, 0, at.z));
  const geo = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return geo;
}

export class CableLayer {
  readonly group = new THREE.Group();
  /** Carrier of the local player. */
  player: { id: number; s: number } | null = null;
  /** Friends who ride on a cable. */
  friends: () => readonly { x: number; y: number; z: number }[] = () => [];
  /** Deck of an obstacle above the water, 0 = none. */
  deckAt: (x: number, z: number) => number = () => 0;
  private parks: Park[] = [];
  private seen: unknown = null;
  private key = "";
  private hidden: number | null = null;
  private city: CityState | null = null;
  private draftMesh: THREE.Mesh | null = null;
  private time = 0;
  private tradeAt = 0;
  private figures: THREE.InstancedMesh[] = [];
  private readonly paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
  private readonly carriers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.5, 0.7), new THREE.MeshStandardMaterial({ color: STYLE.yellow, roughness: 0.6 }), 200);
  private readonly lines = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 5), new THREE.MeshStandardMaterial({ color: STYLE.cream, roughness: 0.6 }), 200);
  private readonly dummy = new THREE.Object3D();
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor() {
    this.group.name = "cable-parks";
    for (const mesh of [this.carriers, this.lines]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  show(city: CityState): void {
    const routes = city.progress?.routes ?? null;
    if (this.city === city && routes === this.seen) return;
    this.city = city;
    this.seen = routes;
    const own = (routes ?? []).filter((route) => route.cable);
    const key = JSON.stringify(own);
    if (key === this.key) return;
    this.key = key;
    this.tradeAt = 0;
    const before = new Map(this.parks.map((park) => [park.route.id, park]));
    this.parks = own.map((route) => {
      const old = before.get(route.id);
      if (old && JSON.stringify(old.route.points) === JSON.stringify(route.points)) {
        before.delete(route.id);
        old.route = route;
        return old;
      }
      const path = cablePath(route.points);
      const count = cableCarriers(route.points);
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(frame(route.points), this.paint);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      group.visible = route.id !== this.hidden;
      this.group.add(group);
      const start = cableStart(route.points);
      return { route, path, start, side: dockSide(route.points, path, start), group, phase: 0, gap: path.length / count, laps: Array.from({ length: count }, () => 0), passed: Array.from({ length: count }, () => 0), riding: 0, waiting: 0 };
    });
    for (const park of before.values()) {
      this.group.remove(park.group);
      (park.group.children[0] as THREE.Mesh).geometry.dispose();
    }
  }

  /** What is being laid out takes the place of park `id`. */
  draft(id: number | null, points: readonly number[] | null): void {
    this.hidden = id;
    for (const park of this.parks) park.group.visible = park.route.id !== id;
    if (this.draftMesh) {
      this.group.remove(this.draftMesh);
      this.draftMesh.geometry.dispose();
      this.draftMesh = null;
    }
    if (!points || points.length < 6) return;
    this.draftMesh = new THREE.Mesh(frame(points), this.paint);
    this.group.add(this.draftMesh);
  }

  /** The carrier that reaches the dock next, with enough time to get ready. */
  next(id: number): number {
    const park = this.parks.find((entry) => entry.route.id === id);
    if (!park) return 0;
    const { length } = park.path;
    // Between 22 m and one gap more in front of the dock
    const ahead = spread(park.start - 22 - park.phase, park.gap);
    return spread(park.start - 22 - ahead, length);
  }

  private build(): void {
    for (let look = 0; look < LOOKS; look += 1) {
      const rig = buildWakeboardRiderRig(defaultAvatarForSeed(`cable-${look}`), look % 2 === 1);
      for (let i = 0; i < 40; i += 1) rig.animator.update(0.05, { mode: "ride", boardY: 0, aheadRise: 0, lean: 0, roll: 0, speed: 0.6, airborne: false, airTime: 0, vy: 0, spinRate: 0, flip: 0, grab: "none", handle: new THREE.Vector3(0.3, 0.95, 0.24), switchStance: false, across: 0, grinding: false });
      rig.handleGroup.position.copy(new THREE.Vector3(0.3, 0.95, 0.24)).multiplyScalar(rig.avatar.scale.x).applyQuaternion(rig.avatar.quaternion).add(rig.avatar.position);
      rig.root.updateMatrixWorld(true);
      const mesh = new THREE.InstancedMesh(bakeFigure(rig.root), this.paint, ROOM);
      disposeObject3D(rig.root);
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.figures.push(mesh);
      this.group.add(mesh);
    }
  }

  private figure(look: number, x: number, y: number, z: number, yaw: number, roll = 0): void {
    const mesh = this.figures[look % LOOKS]!;
    if (mesh.count >= ROOM) return;
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, yaw, roll, "YXZ");
    this.dummy.scale.setScalar(1);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count++, this.dummy.matrix);
  }

  private carrier(x: number, z: number, yaw: number): void {
    if (this.carriers.count >= 200) return;
    this.dummy.position.set(x, CABLE_HEIGHT - 0.25, z);
    this.dummy.rotation.set(0, yaw, 0, "YXZ");
    this.dummy.scale.setScalar(1);
    this.dummy.updateMatrix();
    this.carriers.setMatrixAt(this.carriers.count++, this.dummy.matrix);
  }

  private line(x: number, z: number, tx: number, ty: number, tz: number): void {
    if (this.lines.count >= 200) return;
    this.from.set(x, CABLE_HEIGHT - 0.4, z);
    this.to.set(tx, ty, tz);
    this.dummy.position.copy(this.from).add(this.to).multiplyScalar(0.5);
    const len = this.from.distanceTo(this.to);
    this.dummy.quaternion.setFromUnitVectors(this.up, this.to.sub(this.from).divideScalar(Math.max(0.01, len)));
    this.dummy.scale.set(1, len, 1);
    this.dummy.updateMatrix();
    this.lines.setMatrixAt(this.lines.count++, this.dummy.matrix);
  }

  update(dt: number, camera: THREE.Vector3): void {
    if (this.parks.length === 0 && this.carriers.count === 0) return;
    this.time += dt;
    this.tradeAt -= dt;
    const count = this.tradeAt <= 0;
    if (count) this.tradeAt = 4;
    this.carriers.count = this.lines.count = 0;
    for (const mesh of this.figures) mesh.count = 0;
    const friends = this.parks.length > 0 ? this.friends() : [];
    for (const park of this.parks) {
      const { path, route } = park;
      const own = this.player?.id === route.id ? this.player.s : null;
      park.phase = own === null ? park.phase + CABLE_SPEEDS[route.cable!.speed]!.speed * dt : park.phase + spread(own - park.phase + park.gap / 2, park.gap) - park.gap / 2;
      park.phase = spread(park.phase, path.length);
      if (count && this.city) ({ riding: park.riding, waiting: park.waiting } = cableTrade(this.city, route));
      const dock = pathPoint(path, park.start);
      if (route.id === this.hidden || Math.hypot(dock.x - camera.x, camera.y, dock.z - camera.z) > FAR) continue;
      if (this.figures.length === 0) this.build();
      const mates = friends.flatMap((friend) => {
        const near = pathNear(path, friend.x, friend.z);
        return near.dist < 15 ? [{ ...friend, s: spread(near.s + CABLE_LINE * 0.94, path.length) }] : [];
      });
      const taken = (s: number, room: number): boolean => mates.some((mate) => Math.abs(spread(mate.s - s + path.length / 2, path.length) - path.length / 2) < room);
      let busy = park.laps.filter((laps) => laps > 0).length;
      park.laps.forEach((laps, i) => {
        const s = spread(park.phase + i * park.gap, path.length);
        const mine = own !== null && Math.abs(spread(own - s + path.length / 2, path.length) - path.length / 2) < 1;
        // The line comes past the dock: off, on or another lap
        const past = spread(s - CABLE_LINE - park.start, path.length);
        if (past < park.passed[i]!) {
          if (laps > 1) park.laps[i] = laps - 1;
          else {
            if (laps === 1) { park.laps[i] = 0; busy -= 1; }
            else if (busy < park.riding) { park.laps[i] = 2 + ((i * 7 + Math.floor(this.time)) % 3); busy += 1; }
          }
        }
        park.passed[i] = past;
        if (mine || taken(s, 14)) park.laps[i] = 0;
        if (taken(s, 14) && !mine) return;
        const at = pathPoint(path, s);
        this.carrier(at.x, at.z, at.yaw);
        if (mine) return;
        if (park.laps[i]! <= 0) return this.line(at.x, at.z, at.x - Math.sin(at.yaw) * 1.6, CABLE_HEIGHT - 3.4, at.z - Math.cos(at.yaw) * 1.6);
        const behind = pathPoint(path, s - CABLE_LINE * 0.94);
        const sway = Math.sin(this.time * 0.9 + i * 2.1) * 1.5;
        const [x, z] = [behind.x + Math.cos(behind.yaw) * sway, behind.z - Math.sin(behind.yaw) * sway];
        const y = WAKE_WATER_Y + this.deckAt(x, z);
        const yaw = Math.atan2(at.x - x, at.z - z);
        this.figure(i, x, y, z, yaw, Math.cos(this.time * 0.9 + i * 2.1) * -0.16);
        this.line(at.x, at.z, x + Math.sin(yaw) * 0.55, y + 1, z + Math.cos(yaw) * 0.55);
      });
      for (const mate of mates) {
        const at = pathPoint(path, mate.s);
        this.carrier(at.x, at.z, at.yaw);
        this.line(at.x, at.z, mate.x, mate.y + 1, mate.z);
      }
      for (let i = 0; i < park.waiting; i += 1) {
        const along = -3.6 - i * 1.15;
        const beside = park.side * (4.1 + (i % 2) * 0.35);
        this.figure(i + 1, dock.x + Math.sin(dock.yaw) * along + Math.cos(dock.yaw) * beside, DOCK_TOP, dock.z + Math.cos(dock.yaw) * along - Math.sin(dock.yaw) * beside, dock.yaw + Math.sin(i * 3) * 0.4);
      }
    }
    for (const mesh of [this.carriers, this.lines, ...this.figures]) mesh.instanceMatrix.needsUpdate = true;
  }
}
