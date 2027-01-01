/** Dolphin pods on their way around the island (and through the surf), whales far out, manatees in the rivers. Everything follows from the clock. */
import * as THREE from "three";
import { farShape } from "./farShapes.ts";
import { animalHash, findSurfSpots, manateeSpots, oceanMask, type AnimalSpot, type CityState, type SeaAnimalKind } from "../../../shared/src/index.ts";
import { openSea } from "./currents.ts";
import { jetskiTour } from "./jetskiLayer.ts";
import { dolphinModel, manateeModel, whaleModel } from "./seaAnimalModels.ts";
import { PointPool, SURF_WATER_Y, type SurfWavesLayer } from "./surfWaves.ts";

const FAR = 1100;
const DOLPHIN_SPEED = 5.6;
const WHALE_SPEED = 2.6;
const WHALE_CYCLE = 72;
const GRAVITY = 9.8;
/** A rider this near is company for a pod. */
const COMPANY = 150;
const MAX = { dolphin: 40, whale: 3, manatee: 14 } as const;

export interface AnimalPlace { kind: SeaAnimalKind; group: number; x: number; y: number; z: number; yaw: number; pitch: number; /** Height above the water line. */ up: number }
export interface Rider { x: number; z: number }

/** A closed way over the water, asked for by the metre. */
class Loop {
  readonly length: number;
  private readonly curve: THREE.CatmullRomCurve3;
  private readonly at = new THREE.Vector3();
  constructor(points: { x: number; z: number }[]) {
    this.curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p.x, 0, p.z)), true, "centripetal");
    this.curve.arcLengthDivisions = 400;
    this.length = this.curve.getLength();
  }
  put(metres: number, out: { x: number; z: number; yaw: number }): void {
    const u = (((metres % this.length) + this.length) % this.length) / this.length;
    this.curve.getPointAt(u, this.at);
    out.x = this.at.x;
    out.z = this.at.z;
    this.curve.getTangentAt(u, this.at);
    out.yaw = Math.atan2(this.at.x, this.at.z);
  }
}

interface Pod { from: number; count: number; way: number; mix: number; x: number; z: number; yaw: number; seen: boolean; stay: number; cool: number }

export class SeaAnimals {
  readonly group = new THREE.Group();
  /** Everything near enough to be drawn, for photos and taps. */
  readonly places: AnimalPlace[] = [];
  private city: CityState | null = null;
  private stamp: Uint8Array | null = null;
  private open: Float32Array = new Float32Array(0);
  private ring: Loop | null = null;
  private deep: Loop | null = null;
  private pods: Pod[] = [];
  private whales = 0;
  private calm: AnimalSpot[] = [];
  private seed = 1;
  private readonly bodies: Record<SeaAnimalKind, THREE.InstancedMesh>;
  private readonly coarse = {} as Record<SeaAnimalKind, THREE.BufferGeometry>;
  private readonly full: Record<SeaAnimalKind, THREE.BufferGeometry>;
  private readonly shades: Record<SeaAnimalKind, THREE.InstancedMesh>;
  private readonly bend: Record<SeaAnimalKind, THREE.InstancedBufferAttribute>;
  private readonly drops = new PointPool(500, 0.5, 0.8, 8.5, 0.5);
  private readonly mist = new PointPool(260, 1.5, 0.5, 1.4, 1.6);
  private readonly was = new Map<string, number>();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler(0, 0, 0, "YXZ");
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly spot = { x: 0, z: 0, yaw: 0 };
  private readonly night = { value: 0 };

  constructor(private readonly surf: SurfWavesLayer) {
    const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0, side: THREE.DoubleSide });
    const shade = new THREE.MeshBasicMaterial({ color: 0x0d2b38, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });
    for (const material of [skin, shade]) {
      material.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aBend;").replace("#include <begin_vertex>", `#include <begin_vertex>
          // x: beat of the tail, y: how strong, z: whole body bent, w: length
          float along = position.z / aBend.w;
          float tail = clamp(0.5 - along, 0.0, 1.0);
          transformed.y += (sin(aBend.x + along * 4.2) * aBend.y * tail * tail + aBend.z * along * along * 2.0) * aBend.w;`);
      };
    }
    shade.forceSinglePass = true;
    const pale = shade.clone();
    const models = { dolphin: dolphinModel(), whale: whaleModel(), manatee: manateeModel() };
    const make = (kind: SeaAnimalKind, material: THREE.Material): THREE.InstancedMesh => {
      // A shadow in the water only shows its outline
      const shape = material === shade || material === pale ? this.coarse[kind] : models[kind];
      const mesh = new THREE.InstancedMesh(shape, material, MAX[kind]);
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    this.bend = {} as Record<SeaAnimalKind, THREE.InstancedBufferAttribute>;
    for (const kind of ["dolphin", "whale", "manatee"] as const) {
      this.bend[kind] = new THREE.InstancedBufferAttribute(new Float32Array(MAX[kind] * 4), 4);
      models[kind].setAttribute("aBend", this.bend[kind]);
    }
    for (const kind of ["dolphin", "whale", "manatee"] as const) this.coarse[kind] = farShape(models[kind], 22);
    pale.onBeforeCompile = shade.onBeforeCompile;
    pale.opacity = 0.24;
    this.bodies = { dolphin: make("dolphin", skin), whale: make("whale", skin), manatee: make("manatee", skin) };
    this.full = models;
    this.shades = { dolphin: make("dolphin", shade), whale: make("whale", shade), manatee: make("manatee", pale) };
    for (const mesh of Object.values(this.shades)) mesh.renderOrder = 4;
    this.group.add(this.drops.points, this.mist.points);
  }

  sync(city: CityState): void {
    this.city = city;
    const sea = oceanMask(city);
    if (sea === this.stamp) return;
    this.stamp = sea;
    this.open = openSea(city);
    this.seed = city.width * 31 + city.height;
    const tour = jetskiTour(city);
    const out = (p: { x: number; z: number }, by: number): { x: number; z: number } => {
      const r = Math.max(1, Math.hypot(p.x, p.z));
      return { x: p.x * (1 + by / r), z: p.z * (1 + by / r) };
    };
    const way = tour.map((p) => out(p, 26));
    // Where there is surf the pods come in and swim through it
    for (const spot of findSurfSpots(city)) {
      const x = spot.originX - spot.shoreDirX * 12;
      const z = spot.originZ - spot.shoreDirZ * 12;
      let best = 0;
      for (let i = 1; i < way.length; i += 1) if (Math.hypot(way[i]!.x - x, way[i]!.z - z) < Math.hypot(way[best]!.x - x, way[best]!.z - z)) best = i;
      const [a, b] = [way[(best + way.length - 1) % way.length]!, way[(best + 1) % way.length]!];
      if (this.free(a, { x, z }) && this.free({ x, z }, b)) way[best] = { x, z };
    }
    this.ring = new Loop(way);
    this.deep = new Loop(tour.map((p, i) => out(p, 170 + Math.sin(i * 1.7) * 22)));
    const pods = Math.max(2, Math.min(5, Math.round(this.ring.length / 1100)));
    this.pods = Array.from({ length: pods }, (_, i) => ({
      from: (i + animalHash(this.seed + i * 5) * 0.5) / pods, count: 5 + Math.floor(animalHash(i * 3 + this.seed) * 4), way: i % 2 ? -1 : 1, mix: 0, x: 0, z: 0, yaw: 0, seen: false, stay: 0, cool: 0,
    }));
    this.whales = city.width > 90 ? 3 : 2;
    this.calm = manateeSpots(city, this.open);
  }

  /** Distance from the camera to the closest pod or animal. */
  private closest = Infinity;

  /** Sea all the way between two places. */
  private free(a: { x: number; z: number }, b: { x: number; z: number }): boolean {
    for (let t = 0; t <= 1; t += 0.05) if (this.water(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) < 0.3) return false;
    return true;
  }

  /** 1 = open sea, 0 = land or river. */
  private water(x: number, z: number): number {
    const { width: w, height: h } = this.city!;
    const cx = Math.floor(x / 10 + w / 2);
    const cy = Math.floor(z / 10 + h / 2);
    return cx < 0 || cy < 0 || cx >= w || cy >= h ? 1 : this.open[cy * w + cx]!;
  }

  /** `riders`: everybody on the water, for the company. `now`: seconds of the shared clock. */
  update(dt: number, camera: THREE.Vector3, riders: readonly Rider[], night: number, low: boolean, now = Date.now() / 1000): void {
    this.places.length = 0;
    const count = { dolphin: 0, whale: 0, manatee: 0 };
    if (!this.city || !this.ring || !this.deep) return;
    this.night.value = night;
    this.closest = Infinity;
    const near = (x: number, z: number): boolean => {
      const away = Math.hypot(x - camera.x, camera.y, z - camera.z);
      this.closest = Math.min(this.closest, away);
      return Math.hypot(x - camera.x, z - camera.z) < FAR;
    };
    this.pods.forEach((pod, i) => {
      this.ring!.put(pod.way * now * DOLPHIN_SPEED + pod.from * this.ring!.length, this.spot);
      const yaw = this.spot.yaw + (pod.way < 0 ? Math.PI : 0);
      this.keepCompany(pod, dt, riders, yaw);
      if (!near(pod.x, pod.z)) return;
      for (let k = 0; k < pod.count; k += 1) this.dolphin(pod, i, k, now, count);
    });
    for (let i = 0; i < this.whales; i += 1) this.whale(i, now, near, count);
    this.calm.forEach((spot, i) => {
      if (!near(spot.x, spot.z)) return;
      for (let k = 0; k < 3; k += 1) this.manatee(spot, i, k, now, count);
    });
    for (const kind of ["dolphin", "whale", "manatee"] as const) {
      for (const mesh of [this.bodies[kind], this.shades[kind]]) {
        mesh.count = count[kind];
        mesh.visible = count[kind] > 0;
        if (count[kind] > 0) mesh.instanceMatrix.needsUpdate = true;
      }
      if (count[kind] > 0) this.bend[kind].needsUpdate = true;
      this.bodies[kind].castShadow = !low;
      this.bodies[kind].geometry = this.closest < 120 ? this.full[kind] : this.coarse[kind];
    }
    (this.shades.dolphin.material as THREE.MeshBasicMaterial).opacity = 0.4 - night * 0.2;
    this.drops.update(dt);
    this.mist.update(dt);
  }

  /** A pod leaves its way for a surfer, a board or a boat close by, swims along for a while and goes back. */
  private keepCompany(pod: Pod, dt: number, riders: readonly Rider[], yaw: number): void {
    if (pod.cool > 0) pod.cool = Math.max(0, pod.cool - dt);
    let mate: Rider | null = null;
    if (pod.cool <= 0) {
      let best = COMPANY;
      for (const rider of riders) {
        const d = Math.hypot(rider.x - this.spot.x, rider.z - this.spot.z);
        if (d < best && this.water(rider.x, rider.z) > 0.5) { best = d; mate = rider; }
      }
      if (mate) {
        if (pod.stay <= 0) pod.stay = 15 + Math.random() * 25;
        else pod.stay -= dt;
        if (pod.stay <= 0) {
          pod.stay = 0;
          pod.cool = 60 + Math.random() * 180;
          mate = null;
        }
      } else if (pod.stay > 0 && pod.mix < 0.05) {
        pod.stay = 0;
      }
    }
    pod.mix += ((mate ? 1 : 0) - pod.mix) * (1 - Math.exp(-dt / 5));
    if (mate) this.company.set(pod, mate);
    const friend = this.company.get(pod);
    const k = friend ? pod.mix * pod.mix * (3 - 2 * pod.mix) : 0;
    const x = friend ? this.spot.x + (friend.x - this.spot.x) * k : this.spot.x;
    const z = friend ? this.spot.z + (friend.z - this.spot.z) * k : this.spot.z;
    const step = Math.hypot(x - pod.x, z - pod.z);
    // Look where it really goes, so nobody swims sideways
    const goal = pod.seen && k > 0.02 && step > 0.01 && step < 8 ? Math.atan2(x - pod.x, z - pod.z) : yaw;
    const turn = Math.atan2(Math.sin(goal - pod.yaw), Math.cos(goal - pod.yaw));
    pod.yaw = pod.seen && k > 0.02 ? pod.yaw + turn * (1 - Math.exp(-dt * 2.5)) : yaw;
    pod.x = x;
    pod.z = z;
    pod.seen = true;
    if (!mate && pod.mix < 0.01) this.company.delete(pod);
  }
  private readonly company = new Map<Pod, Rider>();

  private dolphin(pod: Pod, i: number, k: number, now: number, count: { dolphin: number }): void {
    const h = animalHash(this.seed + i * 97 + k * 13);
    const h2 = animalHash(this.seed + i * 41 + k * 29);
    const side = (k % 2 ? 1 : -1) * (1.8 + Math.floor(k / 2) * 2.3 + h * 1.4) * (1 + pod.mix * 0.7);
    const ahead = (h2 - 0.5) * 7 - Math.floor(k / 2) * 1.6 + Math.sin(now * 0.31 + h * 40) * 1.6;
    const [sn, cs] = [Math.sin(pod.yaw), Math.cos(pod.yaw)];
    const x = pod.x + cs * side + sn * ahead;
    const z = pod.z - sn * side + cs * ahead;
    if (this.water(x, z) < 0.2) return;
    const swell = this.surf.swellAt(x, z);
    const base = SURF_WATER_Y + swell;
    // Every one jumps in its own beat; in a wave higher and more often
    const beat = 7.5 + h * 6;
    const u = ((now / beat + h2 * 9) % 1) * beat;
    const high = 1.1 + animalHash(Math.floor(now / beat + h2 * 9) * 7 + k) * 1.5 + (swell > 0.6 ? 0.9 : 0);
    const flight = 2 * Math.sqrt((2 * (high + 0.9)) / GRAVITY);
    let up: number;
    let pitch: number;
    let bend = 0;
    if (u < flight) {
      const v0 = (GRAVITY * flight) / 2;
      up = -0.9 + v0 * u - (GRAVITY / 2) * u * u;
      pitch = -Math.atan2(v0 - GRAVITY * u, DOLPHIN_SPEED + 1.5);
      bend = -0.09;
    } else {
      // In between: up for air in a flat arch
      const wave = Math.sin((u - flight) * 1.9 + 4.2);
      up = -0.78 + Math.max(0, wave) * 0.72;
      pitch = -Math.cos((u - flight) * 1.9 + 4.2) * 0.26;
      bend = wave > 0 ? -0.03 : 0;
    }
    this.splash(`d${i}.${k}`, x, base, z, up, 10, 1.5);
    this.put("dolphin", count.dolphin, x, base + up, z, pod.yaw + Math.sin(now * 0.5 + h * 20) * 0.08, pitch, 0.92 + h * 0.22, [now * 7 + h * 9, u < flight ? 0.02 : 0.045, bend, 3.2], base, i);
    count.dolphin += 1;
  }

  private whale(i: number, now: number, near: (x: number, z: number) => boolean, count: { whale: number }): void {
    const deep = this.deep!;
    deep.put(now * WHALE_SPEED + ((i + 0.3) / this.whales) * deep.length, this.spot);
    const { x, z, yaw } = this.spot;
    if (!near(x, z)) return;
    const turn = now / WHALE_CYCLE + i * 0.37;
    const u = (turn % 1) * WHALE_CYCLE;
    const leap = animalHash(Math.floor(turn) * 3 + i) < 0.4;
    const base = SURF_WATER_Y;
    let up = -9;
    let pitch = 0;
    let bend = 0;
    if (u > 14 && u < 46) {
      // At the surface: three breaths, the back rolls through the water
      const breath = Math.sin(((u - 14) / 32) * Math.PI * 6 - Math.PI / 2);
      up = -1.9 + THREE.MathUtils.smoothstep(u, 14, 18) * 0.75 + breath * 0.42;
      pitch = -Math.cos(((u - 14) / 32) * Math.PI * 6 - Math.PI / 2) * 0.05;
      const k = Math.floor(((u - 14) / 32) * 3);
      const t = u - 14 - ((k + 0.42) / 3) * 32;
      if (t > 0 && t < 1.1) this.blow(x + Math.sin(yaw) * 4.6, base + up + 1.45, z + Math.cos(yaw) * 4.6);
    } else if (u >= 46 && u < 56) {
      // Down head first, the fluke comes up last
      const d = (u - 46) / 10;
      pitch = THREE.MathUtils.smoothstep(d, 0, 0.6) * 0.85;
      up = -1.4 - d * d * 7.5;
      bend = -Math.sin(Math.min(1, d * 1.3) * Math.PI) * 0.06;
    } else if (leap && u > 62 && u < 66.2) {
      const t = u - 62;
      const v0 = (GRAVITY * 0.62 * 4.2) / 2;
      up = -10.6 + v0 * t - GRAVITY * 0.31 * t * t;
      pitch = -1.15 + Math.max(0, t - 1.4) * 0.55;
      bend = -0.03;
    } else if (u > 10 && u <= 14) up = -9 + THREE.MathUtils.smoothstep(u, 10, 14) * 7.1;
    if (up < -7) return;
    this.splash(`w${i}`, x, base, z, up + 0.8, leap && u > 60 ? 90 : 14, 4.5);
    this.put("whale", count.whale, x, base + up, z, yaw, pitch, 1, [now * 1.3 + i, 0.03, bend, 15], base, i);
    count.whale += 1;
  }

  private manatee(spot: AnimalSpot, i: number, k: number, now: number, count: { manatee: number }): void {
    const h = animalHash(this.seed + i * 53 + k * 17 + 5);
    const calf = k === 2;
    // The calf stays beside its mother
    const own = calf ? 0 : k;
    const a = now * 0.045 * (i % 2 ? 1 : -1) + own * Math.PI + h * 0.4;
    const r = spot.room * (own ? 0.75 : 1);
    const dir = i % 2 ? 1 : -1;
    const x = spot.x + Math.sin(a) * r + (calf ? Math.cos(a) * 1.3 : 0);
    const z = spot.z + Math.cos(a) * r * 0.7 + (calf ? 1.1 : 0);
    const yaw = Math.atan2(Math.cos(a) * dir, -Math.sin(a) * dir * 0.7);
    const base = SURF_WATER_Y - 0.06;
    const breath = Math.max(0, Math.sin(now * 0.42 + h * 20));
    const up = -0.5 + breath * 0.24;
    this.put("manatee", count.manatee, x, base + up, z, yaw, -breath * 0.12, calf ? 0.58 : 1.05 + h * 0.15, [now * 1.6 + h * 9, 0.05, 0, 3.4], base, i);
    count.manatee += 1;
  }

  private put(kind: SeaAnimalKind, n: number, x: number, y: number, z: number, yaw: number, pitch: number, size: number, bend: readonly [number, number, number, number], base: number, group: number): void {
    if (n >= MAX[kind]) return;
    this.q.setFromEuler(this.e.set(pitch, yaw, 0));
    this.m.compose(this.p.set(x, y, z), this.q, this.s.setScalar(size));
    this.bodies[kind].setMatrixAt(n, this.m);
    // Under water a dark shape is left on the surface; in the air it is the shadow on the water
    const sunk = kind === "whale" ? y - base < -4.5 : false;
    this.q.setFromEuler(this.e.set(0, yaw, 0));
    this.m.compose(this.p.set(x, base + 0.05, z), this.q, this.s.set(size * (sunk ? 0.8 : 1), 0.004, size * Math.max(0.35, Math.cos(pitch)) * (sunk ? 0.8 : 1)));
    this.shades[kind].setMatrixAt(n, this.m);
    this.bend[kind].setXYZW(n, ...bend);
    this.places.push({ kind, group, x, y, z, yaw, pitch, up: y - base });
  }

  /** Water flies where a body goes through the surface. */
  private splash(id: string, x: number, base: number, z: number, up: number, drops: number, wide: number): void {
    const before = this.was.get(id) ?? up;
    // Looking ahead for a photo leaves no drops
    if (!this.live) return;
    this.was.set(id, up);
    if (before < -0.15 === up < -0.15 || Math.abs(up - before) > 3) return;
    for (let k = 0; k < drops; k += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = Math.random() * wide;
      this.drops.emit(x + Math.cos(a) * v * 0.3, base + 0.1, z + Math.sin(a) * v * 0.3, Math.cos(a) * v, 1.5 + Math.random() * wide * 1.5, Math.sin(a) * v, 0.6 + Math.random() * 0.8);
    }
  }

  private live = true;

  private blow(x: number, y: number, z: number): void {
    if (!this.live) return;
    for (let k = 0; k < 3; k += 1) this.mist.emit(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 1.1, 6 + Math.random() * 3.5, (Math.random() - 0.5) * 1.1, 1 + Math.random() * 0.9);
  }

  /** The animal nearest to a place on the water. */
  nearest(x: number, z: number, within: number, only?: SeaAnimalKind): AnimalPlace | null {
    let best: AnimalPlace | null = null;
    let dist = within;
    for (const place of this.places) {
      if (only && place.kind !== only) continue;
      const d = Math.hypot(place.x - x, place.z - z);
      if (d < dist && place.up > -6) { dist = d; best = place; }
    }
    return best;
  }

  /** Seconds from now until the best moment for a picture: a dolphin high in the air, the whale's fluke, a manatee's nose. */
  moment(kind: SeaAnimalKind, group: number, camera: THREE.Vector3, now = Date.now() / 1000): { at: number; place: AnimalPlace } | null {
    let best: { at: number; place: AnimalPlace; score: number } | null = null;
    this.live = false;
    for (let t = 0; t < (kind === "whale" ? WHALE_CYCLE : 14); t += kind === "whale" ? 0.6 : 0.15) {
      this.update(0, camera, [], this.night.value, true, now + t);
      for (const place of this.places) {
        if (place.kind !== kind || place.group !== group) continue;
        const score = place.up + (kind === "whale" && place.pitch > 0.7 && place.up > -4.5 ? 9 : 0) - t * 0.02;
        if (!best || score > best.score) best = { at: now + t, place: { ...place }, score };
      }
    }
    this.live = true;
    return best;
  }
}
