/** Snow the rider really feels: natural kickers along the run, board contact with the slope, and the track left behind. */
import * as THREE from "three";
import { snowBalance } from "../render/look.ts";
import { KICKER } from "../render/skiShapes.ts";
import { CELL_SIZE, ServiceKind, activeSnowCannonSprays, pisteDownYaw, pistePoint, localSnowDepthMeters, sampleLiveTerrainHeight, type CityState, type FunparkObstacle, type SkiRunRoute } from "../../../shared/src/index.ts";

export interface SnowJump {
  x: number;
  z: number;
  yaw: number;
  /** Run-up length, width and lip height. */
  length: number;
  width: number;
  height: number;
}

const JUMP_SIZES = [
  { side: 3.4, height: 1.25 },
  { side: -4.2, height: 1.7 },
  { side: 2.4, height: 1.45 },
  { side: -3.2, height: 2.1 },
  { side: 3.6, height: 1.5 },
] as const;
const JUMP_GAP = 46;
const GATE_GAP = 46;
/** Half the way between the two poles of a gate. */
const GATE_HALF = 3.6;

/** Kickers shovelled next to the marked run. Same place for everybody on the same mountain. */
export function planSnowJumps(city: CityState, route: SkiRunRoute, obstacles: readonly FunparkObstacle[]): SnowJump[] {
  const out: SnowJump[] = [];
  if (route.path.length < 70) return out;
  const sprays = activeSnowCannonSprays(city);
  for (let n = 0, down = 38; down < route.path.length - 25; n += 1, down += JUMP_GAP) {
    const plan = JUMP_SIZES[n % JUMP_SIZES.length]!;
    const along = route.path.length - down;
    const { x, z } = pistePoint(route, along, plan.side);
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < 14)) continue;
    // Nobody shovels a kicker on grass
    if (localSnowDepthMeters(city, x, z, undefined, sprays) < 0.2) continue;
    const gx = Math.floor(x / CELL_SIZE + city.width / 2);
    const gy = Math.floor(z / CELL_SIZE + city.height / 2);
    let free = true;
    for (let oy = -1; oy <= 1; oy += 1) {
      for (let ox = -1; ox <= 1; ox += 1) {
        const i = (gy + oy) * city.width + gx + ox;
        if (city.services[i] || city.roads[i] || city.zones[i]) free = false;
      }
    }
    if (free) out.push({ x, z, yaw: pisteDownYaw(route, along), length: 6.4, width: 5, height: plan.height });
  }
  return out;
}

export interface SnowGate { x: number; z: number; yaw: number; red: boolean }

/** Slalom gates between the kickers, left and right in turn. The bows of the run lead through them. */
export function planSnowGates(city: CityState, route: SkiRunRoute): SnowGate[] {
  const out: SnowGate[] = [];
  if (route.path.length < 70) return out;
  const sprays = activeSnowCannonSprays(city);
  for (let n = 0, down = 61; down < route.path.length - 14; n += 1, down += GATE_GAP) {
    const along = route.path.length - down;
    const { x, z } = pistePoint(route, along, n % 2 ? 4.4 : -4.4);
    if (localSnowDepthMeters(city, x, z, undefined, sprays) < 0.2) continue;
    const i = Math.floor(z / CELL_SIZE + city.height / 2) * city.width + Math.floor(x / CELL_SIZE + city.width / 2);
    if (city.services[i] || city.roads[i] || city.zones[i]) continue;
    out.push({ x, z, yaw: pisteDownYaw(route, along), red: n % 2 === 0 });
  }
  return out;
}

/** 1 = through the gate, -1 = past it beside the poles, 0 = not there yet. */
export function passGate(gate: SnowGate, fromX: number, fromZ: number, x: number, z: number): number {
  const sin = Math.sin(gate.yaw);
  const cos = Math.cos(gate.yaw);
  const before = (fromX - gate.x) * sin + (fromZ - gate.z) * cos;
  const after = (x - gate.x) * sin + (z - gate.z) * cos;
  if (after < 0) return 0;
  // Passed without crossing its line in this step (jumped back on elsewhere)
  if (before >= 0) return -1;
  const k = before / (before - after);
  const px = fromX + (x - fromX) * k - gate.x;
  const pz = fromZ + (z - fromZ) * k - gate.z;
  return Math.abs(px * cos - pz * sin) <= GATE_HALF + 0.5 ? 1 : -1;
}

/** Two bendy poles with a cloth between them on each side, like in a giant slalom. */
export function buildSnowGates(city: CityState, gates: readonly SnowGate[]): THREE.Group {
  const group = new THREE.Group();
  if (gates.length === 0) return group;
  const pole = new THREE.CylinderGeometry(0.06, 0.07, 2.4, 6);
  const cloth = new THREE.PlaneGeometry(1.1, 0.8);
  const poles = new THREE.InstancedMesh(pole, new THREE.MeshStandardMaterial({ roughness: 0.6 }), gates.length * 4);
  const cloths = new THREE.InstancedMesh(cloth, new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }), gates.length * 2);
  const at = new THREE.Object3D();
  const paint = new THREE.Color();
  gates.forEach((gate, g) => {
    paint.setHex(gate.red ? 0xd9452c : 0x2f7fd0);
    [-1, 1].forEach((side, s) => {
      const place = (across: number, up: number): void => {
        const x = gate.x + Math.cos(gate.yaw) * across;
        const z = gate.z - Math.sin(gate.yaw) * across;
        at.position.set(x, sampleLiveTerrainHeight(city, x, z) + up, z);
        at.rotation.set(0, gate.yaw, 0);
        at.updateMatrix();
      };
      for (let k = 0; k < 2; k += 1) {
        place(side * (GATE_HALF + k * 1.1), 1.35);
        poles.setMatrixAt(g * 4 + s * 2 + k, at.matrix);
        poles.setColorAt(g * 4 + s * 2 + k, paint);
      }
      place(side * (GATE_HALF + 0.55), 1.85);
      cloths.setMatrixAt(g * 2 + s, at.matrix);
      cloths.setColorAt(g * 2 + s, paint);
    });
  });
  poles.castShadow = true;
  group.add(poles, cloths);
  return group;
}

/** The built kickers of the snow park are real ramps as well. They turn with the building and lie on its slope. */
export function builtKickers(obstacles: readonly FunparkObstacle[]): SnowJump[] {
  return obstacles.filter((o) => o.kind === ServiceKind.FunparkKicker).map((o) => ({
    x: o.x + Math.sin(o.yaw) * KICKER.lip, z: o.z + Math.cos(o.yaw) * KICKER.lip, yaw: o.yaw, length: KICKER.length, width: KICKER.width, height: KICKER.height * o.scale,
  }));
}

/** Height a kicker adds at a point: a hollow curve up to a sharp lip, soft at the sides. */
export function snowJumpHeight(jumps: readonly SnowJump[], x: number, z: number): number {
  let h = 0;
  for (const j of jumps) {
    const dx = x - j.x;
    const dz = z - j.z;
    const along = dx * Math.sin(j.yaw) + dz * Math.cos(j.yaw);
    const across = dx * Math.cos(j.yaw) - dz * Math.sin(j.yaw);
    if (along < -j.length || along > 0 || Math.abs(across) > j.width * 0.5) continue;
    const u = (along + j.length) / j.length;
    const side = Math.min(1, (j.width * 0.5 - Math.abs(across)) / 0.9);
    h = Math.max(h, j.height * Math.pow(u, 1.55) * side);
  }
  return h;
}

/** Snow wedges with a blue lip line and two flexible poles, like in a real park. */
export function buildSnowJumps(city: CityState, jumps: readonly SnowJump[]): THREE.Group {
  const group = new THREE.Group();
  const snow = new THREE.MeshStandardMaterial({ color: 0xf1f6fc, roughness: 0.94, side: THREE.DoubleSide });
  snow.color.multiply(snowBalance(city.gen?.biome ?? "temperate"));
  const dye = new THREE.MeshStandardMaterial({ color: 0x2f7fd0, roughness: 0.9 });
  const pole = new THREE.MeshStandardMaterial({ color: 0xe8502f, roughness: 0.6 });
  const NA = 12;
  const NC = 10;
  for (const j of jumps) {
    const sin = Math.sin(j.yaw);
    const cos = Math.cos(j.yaw);
    const ground = (along: number, across: number): [number, number, number] => {
      const x = j.x + sin * along + cos * across;
      const z = j.z + cos * along - sin * across;
      return [x, sampleLiveTerrainHeight(city, x, z), z];
    };
    const pos: number[] = [];
    const idx: number[] = [];
    // Top, then one extra row that drops down behind the lip
    for (let a = 0; a <= NA + 1; a += 1) {
      for (let c = 0; c <= NC; c += 1) {
        const last = a === NA + 1;
        const along = last ? 1.1 : -j.length + (a / NA) * j.length;
        const across = (c / NC - 0.5) * j.width * (last ? 1.12 : 1);
        const g = ground(along, across);
        const top = last ? -0.15 : snowJumpHeight([j], j.x + sin * (along - 0.001) + cos * across * 0.998, j.z + cos * (along - 0.001) - sin * across * 0.998);
        pos.push(g[0], g[1] + top + (top > 0 ? 0.03 : -0.06), g[2]);
        if (a <= NA && c < NC) {
          const i = a * (NC + 1) + c;
          idx.push(i, i + NC + 1, i + 1, i + 1, i + NC + 1, i + NC + 2);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, snow);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    const lip = ground(-0.16, 0);
    const line = new THREE.Mesh(new THREE.BoxGeometry(j.width * 0.72, 0.05, 0.16), dye);
    line.position.set(lip[0], lip[1] + j.height * 0.97 + 0.04, lip[2]);
    line.rotation.y = j.yaw;
    group.add(line);
    for (const side of [-1, 1]) {
      const at = ground(-0.4, side * (j.width * 0.5 + 0.35));
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 2.5, 6), pole);
      stick.position.set(at[0], at[1] + 1.1, at[2]);
      group.add(stick);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.02), pole);
      flag.position.set(at[0] + 0.25, at[1] + 2.15, at[2]);
      group.add(flag);
    }
  }
  return group;
}

export interface BoardContact {
  /** Height of the board centre so that nothing dips into the ground. */
  y: number;
  /** Nose-down angle that lays the board flat between nose and tail. */
  pitch: number;
}

/**
 * Lay a board on uneven ground: it rests on its nose and tail, or on the hump between them, never inside it.
 * `yaw` is the direction of travel.
 */
export function restBoard(height: (x: number, z: number) => number, x: number, z: number, yaw: number, half: number): BoardContact {
  const s = Math.sin(yaw) * half;
  const c = Math.cos(yaw) * half;
  const nose = height(x + s, z + c);
  const tail = height(x - s, z - c);
  const mid = height(x, z);
  const noseIn = height(x + s * 0.5, z + c * 0.5);
  const tailIn = height(x - s * 0.5, z - c * 0.5);
  const pitch = Math.atan2(tail - nose, half * 2);
  const line = (nose + tail) * 0.5;
  const quarter = (nose - tail) * 0.25;
  const y = Math.max(line, mid, noseIn - quarter, tailIn + quarter);
  return { y, pitch };
}

const TRACK = 150;
const ROWS = 6;
/** Offset across, height and tint of the groove: berm, edge, floor, floor, edge, berm. */
const GROOVE = [
  [-1.5, 0, 0], [-1, 0.09, 0.2], [-0.55, 0, 1], [0.55, 0, 1], [1, 0.09, 0.2], [1.5, 0, 0],
] as const;

/** Carved groove in the snow behind the board. */
export class SnowTrack {
  readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.BufferGeometry();
  private readonly pos = new THREE.BufferAttribute(new Float32Array(TRACK * ROWS * 3), 3);
  private readonly col = new THREE.BufferAttribute(new Float32Array(TRACK * ROWS * 4), 4);
  private readonly points: { x: number; y: number; z: number; rx: number; rz: number; w: number; press: number; h: number[] }[] = [];

  constructor() {
    this.geo.setAttribute("position", this.pos);
    this.geo.setAttribute("color", this.col);
    const idx: number[] = [];
    for (let r = 0; r < TRACK - 1; r += 1) {
      for (let c = 0; c < ROWS - 1; c += 1) {
        const i = r * ROWS + c;
        idx.push(i, i + ROWS, i + 1, i + 1, i + ROWS, i + ROWS + 1);
      }
    }
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** `press` 0 = in the air, 1 = deep edge. */
  update(x: number, y: number, z: number, press: number, wide: number, height: (x: number, z: number) => number): void {
    const p = this.points;
    const last = p[1] ?? p[0];
    const dx = last ? x - last.x : 0;
    const dz = last ? z - last.z : 0;
    const step = Math.hypot(dx, dz);
    if (step > 12) p.length = 0;
    const len = Math.max(step, 0.001);
    const live = { x, y, z, rx: dz / len, rz: -dx / len, w: wide, press, h: [] as number[] };
    // Only the row under the board asks for the ground. Older rows keep what they found when they were carved.
    for (const g of GROOVE) live.h.push(press > 0 ? height(x + live.rx * g[0] * wide, z + live.rz * g[0] * wide) : y);
    if (p.length === 0) p.push(live, { ...live });
    else {
      p[0] = live;
      if (step > 0.6) {
        p.unshift({ ...live });
        if (p.length > TRACK) p.pop();
      }
    }
    for (let r = 0; r < TRACK; r += 1) {
      const q = p[Math.min(r, p.length - 1)]!;
      const fade = Math.min(1, (TRACK - r) / 30) * q.press;
      for (let c = 0; c < ROWS; c += 1) {
        const g = GROOVE[c]!;
        const px = q.x + q.rx * g[0] * q.w;
        const pz = q.z + q.rz * g[0] * q.w;
        const i = r * ROWS + c;
        this.pos.setXYZ(i, px, q.h[c]! + 0.04 + g[1] * q.press, pz);
        this.col.setXYZW(i, 0.52, 0.65, 0.83, g[2] * fade * 0.62);
      }
    }
    this.pos.needsUpdate = true;
    this.col.needsUpdate = true;
  }

  clear(): void {
    this.points.length = 0;
  }

  dispose(): void {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
