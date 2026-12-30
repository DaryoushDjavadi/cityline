/**
 * View "Verkehr": every lane of every road as a line, green where cars roll and red where they stand.
 * The lines follow the same way as the cars (carLane.ts). Shapes are built once per road network, colours a few times a second.
 */
import * as THREE from "three";
import { LANE, lanePose, TURN, type Flat } from "./carLane.ts";

export interface LineCar { from: number; to: number; /** Units per second right now, and how fast it would like to go. */ going?: number; wish?: number; leaving?: boolean }
export interface LineRoads {
  graph(): ReadonlyMap<number, readonly number[]>;
  point(cell: number): Flat;
  height(x: number, z: number, from: number, to: number, t: number): number;
}

const STEPS = 8;
const EVERY = 0.25;
const FREE = new THREE.Color(0x2fd466);
const SLOW = new THREE.Color(0xffc12e);
const JAM = new THREE.Color(0xf03a1c);

const stands = (car: { going: number; wish: number }): boolean => car.wish <= 0.1 || car.going / car.wish < 0.25;

/** 0 = free, 1 = jam. One car waiting is only slow, two standing behind each other are a jam. */
export function laneJam(cars: readonly { going: number; wish: number }[]): number {
  let stood = 0;
  let sum = 0;
  for (const car of cars) {
    const slow = car.wish > 0.1 ? 1 - Math.min(1, car.going / car.wish) : 1;
    sum += slow;
    if (stands(car)) stood += 1;
  }
  if (cars.length === 0) return 0;
  return Math.min(1, Math.max((sum / cars.length) * 0.5, stood >= 2 ? 1 : 0));
}

/** The jam creeps up in a second or two and clears more slowly, so lines don't flicker. */
export const easeJam = (now: number, aim: number, dt: number): number => now + (aim - now) * (1 - Math.exp(-dt / (aim > now ? 1.4 : 4)));

/** Key of one direction of an edge. */
export const laneKey = (from: number, to: number): number => from * 65536 + to;

export class TrafficLines {
  readonly group = new THREE.Group();
  private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  /** `before` and `after`: lanes leading here and onwards, for queues longer than one piece of road. */
  private readonly lanes = new Map<number, { at: number; jam: number; shown: number; before: number[]; after: number[] }>();
  private readonly stood = new Set<number>();
  private readonly cars = new Map<number, { going: number; wish: number }[]>();
  private built = "";
  private wait = 0;
  private readonly uniforms = { uLineWidth: { value: 0.8 }, uLineTime: { value: 0 } };
  private readonly tint = new THREE.Color();

  constructor() {
    this.group.visible = false;
  }

  /** `stamp` changes with the roads or the ground. */
  update(dt: number, on: boolean, stamp: string, roads: LineRoads, cars: readonly LineCar[], eye: number): void {
    this.group.visible = on;
    if (!on) return;
    if (stamp !== this.built) {
      this.built = stamp;
      this.build(roads);
      this.wait = 0;
    }
    if (!this.mesh) return;
    // As wide as needed to be read from far away, never wider than the lane
    this.uniforms.uLineWidth.value = Math.min(LANE * 1.75, Math.max(0.55, eye * 0.0105));
    this.uniforms.uLineTime.value = (this.uniforms.uLineTime.value + dt) % 1000;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = EVERY;
    for (const list of this.cars.values()) list.length = 0;
    for (const car of cars) {
      const key = laneKey(car.from, car.to);
      if (car.leaving || !this.lanes.has(key)) continue;
      const list = this.cars.get(key) ?? [];
      if (list.length === 0) this.cars.set(key, list);
      list.push({ going: car.going ?? 0, wish: car.wish ?? 0 });
    }
    this.stood.clear();
    for (const [key, list] of this.cars) if (list.some(stands)) this.stood.add(key);
    const colors = this.mesh.geometry.getAttribute("color") as THREE.BufferAttribute;
    let changed = false;
    for (const [key, lane] of this.lanes) {
      const queue = this.stood.has(key) && (lane.after.some((one) => this.stood.has(one)) || lane.before.some((one) => this.stood.has(one)));
      lane.jam = easeJam(lane.jam, queue ? 1 : laneJam(this.cars.get(key) ?? []), EVERY);
      if (Math.abs(lane.jam - lane.shown) < 0.02) continue;
      lane.shown = lane.jam;
      this.paint(colors, lane.at, lane.jam);
      changed = true;
    }
    if (changed) colors.needsUpdate = true;
  }

  private paint(colors: THREE.BufferAttribute, at: number, jam: number): void {
    const c = this.tint;
    if (jam < 0.5) c.copy(FREE).lerp(SLOW, jam * 2);
    else c.copy(SLOW).lerp(JAM, jam * 2 - 1);
    // The fourth value slows the running dashes down
    for (let i = 0; i < (STEPS + 1) * 2; i += 1) colors.setXYZW(at + i, c.r, c.g, c.b, 1 - jam);
  }

  private build(roads: LineRoads): void {
    this.drop();
    const position: number[] = [];
    const side: number[] = [];
    const along: number[] = [];
    const index: number[] = [];
    const old = new Map([...this.lanes].map(([key, lane]) => [key, lane.jam]));
    this.lanes.clear();
    const pose = { x: 0, z: 0, yaw: 0 };
    const graph = roads.graph();
    for (const [from, links] of graph) for (const to of links) {
      const next = graph.get(to);
      if (!next) continue;
      // Through bends the line goes round with the cars, at junctions it ends before the crossing
      const other = (cell: number, not: number): number | undefined => {
        const list = graph.get(cell) ?? [];
        return list.length === 2 ? list.find((one) => one !== not) : undefined;
      };
      const before = other(from, to);
      const after = other(to, from);
      const [a, b] = [roads.point(from), roads.point(to)];
      const t0 = before === undefined ? TURN : 0;
      const t1 = after === undefined ? 1 - TURN : 1;
      const at = position.length / 3;
      for (let i = 0; i <= STEPS; i += 1) {
        const t = t0 + ((t1 - t0) * i) / STEPS;
        lanePose(a, b, t, before === undefined ? null : roads.point(before), after === undefined ? null : roads.point(after), pose);
        const y = roads.height(pose.x, pose.z, from, to, t) + 0.16;
        const [sx, sz] = [-Math.cos(pose.yaw), Math.sin(pose.yaw)];
        for (const s of [-0.5, 0.5]) {
          position.push(pose.x, y, pose.z);
          side.push(sx * s, sz * s);
          along.push(t * Math.hypot(b.x - a.x, b.z - a.z), s * 2);
        }
        if (i < STEPS) index.push(at + i * 2, at + i * 2 + 1, at + i * 2 + 2, at + i * 2 + 1, at + i * 2 + 3, at + i * 2 + 2);
      }
      this.lanes.set(laneKey(from, to), { at, jam: old.get(laneKey(from, to)) ?? 0, shown: -1,
        before: (graph.get(from) ?? []).filter((one) => one !== to).map((one) => laneKey(one, from)),
        after: next.filter((one) => one !== from).map((one) => laneKey(to, one)) });
    }
    if (position.length === 0) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute("aSide", new THREE.BufferAttribute(new Float32Array(side), 2));
    geometry.setAttribute("aAlong", new THREE.BufferAttribute(new Float32Array(along), 2));
    geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array((position.length / 3) * 4), 4));
    geometry.setIndex(index);
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    // A jam is wider than the cars standing on it, or they would hide the red
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 aSide;\nattribute vec2 aAlong;\nuniform float uLineWidth;\nvarying vec2 vAlong;")
        .replace("#include <begin_vertex>", "float jamWide = 1.0 - color.a;\nvec3 transformed = position + vec3(aSide.x, 0.012 * jamWide, aSide.y) * max(uLineWidth * (1.0 + 0.4 * jamWide), 4.1 * smoothstep(0.3, 0.8, jamWide));\nvAlong = aAlong;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uLineTime;\nvarying vec2 vAlong;")
        // Light arrowheads run along in driving direction, one per road cell; in a jam there are none
        .replace("#include <color_fragment>", "float free = vColor.a;\nfloat run = fract((vAlong.x + abs(vAlong.y) * 1.1) * 0.1 - uLineTime * 0.6);\nfloat edge = fwidth(vAlong.x) * 0.1;\nfloat arrow = smoothstep(0.42 - edge, 0.42 + edge, run) * (1.0 - smoothstep(0.55 - edge, 0.55 + edge, run)) * step(abs(vAlong.y), 0.78) * step(0.72, free);\ndiffuseColor.rgb = mix(vColor.rgb, vec3(1.0), arrow * 0.55);\ndiffuseColor.a = 1.0;");
    };
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.group.add(this.mesh);
  }

  private drop(): void {
    if (!this.mesh) return;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh = null;
  }
}
