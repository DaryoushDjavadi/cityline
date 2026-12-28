/** Water behind the wakeboard boat: a real wake with two lips, and the small trail of the board. */
import * as THREE from "three";
import { WAKE_WATER_Y, type WakeBoatState, type WakeHistoryPoint, type WakeSample } from "./wakeboardBoat.ts";

/** The calm sea lies this much below WAKE_WATER_Y (its own slow swell stays under it). */
export const WAKE_REST = -0.2;

/** Where the two lips run: distance from the centre line, by distance behind the stern. */
export function wakeCrestOffset(distBehind: number): number {
  return 1.25 + distBehind * 0.2;
}

/**
 * Height of the lips. Grows behind the stern, is highest where the rider crosses, then flattens out.
 * `along` is a fixed place on the water, so the wave is not the same height everywhere.
 */
export function wakeCrestHeight(distBehind: number, along: number, speed: number): number {
  const build = Math.min(1, distBehind / 5);
  const decay = 1 / (1 + Math.pow(Math.max(0, distBehind - 13) / 13, 2));
  const uneven = 0.86 + 0.2 * Math.sin(along * 0.23) + 0.12 * Math.sin(along * 0.61 + 1.3);
  const power = Math.max(0, Math.min(1.25, (speed - 3) / 13));
  return 1.3 * build * decay * uneven * power;
}

/** Cross section: long ramp outside up to the lip, between the lips the water stays up and only dips a little towards the middle. */
export function wakeProfile(absLateral: number, crestOffset: number, crestHeight: number, distBehind: number): number {
  const s = absLateral - crestOffset;
  const lip = s > 0 ? Math.exp(-Math.pow(s / 1.35, 2)) : 0.7 + 0.3 * Math.pow(absLateral / crestOffset, 2);
  const second = Math.exp(-Math.pow((s - 2.7) / 0.6, 2)) * 0.13;
  const wash = Math.exp(-Math.pow(absLateral / 0.7, 2)) * 0.16 * Math.exp(-distBehind / 4);
  return WAKE_REST + crestHeight * (lip + second) + wash;
}

const ROWS = 52;
const ROW_GAP = 0.8;
/** Vertices from left to right, in units measured from the lip. */
const CROSS = [-1, -0.6, -0.25, 0] as const;
const LIP = [-1.1, -0.8, -0.55, -0.3, 0, 0.25, 0.55, 0.95, 1.45, 2.1, 2.7, 3.4] as const;

let foamTexture: THREE.CanvasTexture | null = null;

/** Soft, broken foam. */
function getFoamTexture(): THREE.CanvasTexture {
  if (foamTexture) return foamTexture;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const c = cv.getContext("2d")!;
  let seed = 7;
  const rnd = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 520; i += 1) {
    const r = 3 + rnd() * rnd() * 20;
    const x = rnd() * 256;
    const y = rnd() * 256;
    for (const ox of [-256, 0, 256]) {
      for (const oy of [-256, 0, 256]) {
        if (x + ox < -r || x + ox > 256 + r || y + oy < -r || y + oy > 256 + r) continue;
        const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, "rgba(255,255,255,0.55)");
        g.addColorStop(0.7, "rgba(255,255,255,0.3)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  }
  foamTexture = new THREE.CanvasTexture(cv);
  foamTexture.wrapS = foamTexture.wrapT = THREE.RepeatWrapping;
  return foamTexture;
}

function gridIndex(rows: number, cols: number): number[] {
  const out: number[] = [];
  for (let r = 0; r < rows - 1; r += 1) {
    for (let c = 0; c < cols - 1; c += 1) {
      const a = r * cols + c;
      out.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols);
    }
  }
  return out;
}

export class WakeTrail {
  /** Water surface; the foam lies on top as its child. */
  readonly mesh: THREE.Mesh;
  /** [0] is the moving stern, the others stay fixed on the water. */
  readonly history: WakeHistoryPoint[] = [];
  private readonly cols: number;
  private readonly geo = new THREE.BufferGeometry();
  private readonly foamGeo = new THREE.BufferGeometry();
  private readonly pos: THREE.BufferAttribute;
  private readonly tint: THREE.BufferAttribute;
  private readonly foam: THREE.BufferAttribute;
  private readonly uv: THREE.BufferAttribute;

  constructor() {
    this.cols = (LIP.length + CROSS.length) * 2 - 1;
    const n = ROWS * this.cols;
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.tint = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
    this.foam = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
    this.uv = new THREE.BufferAttribute(new Float32Array(n * 2), 2);
    const index = gridIndex(ROWS, this.cols);
    this.geo.setAttribute("position", this.pos);
    this.geo.setAttribute("color", this.tint);
    this.geo.setIndex(index);
    this.foamGeo.setAttribute("position", this.pos);
    this.foamGeo.setAttribute("color", this.foam);
    this.foamGeo.setAttribute("uv", this.uv);
    this.foamGeo.setIndex(index);
    this.mesh = new THREE.Mesh(
      this.geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.16, metalness: 0.05, side: THREE.DoubleSide }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    const foamMesh = new THREE.Mesh(
      this.foamGeo,
      new THREE.MeshBasicMaterial({ map: getFoamTextureSafe(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
    );
    foamMesh.frustumCulled = false;
    foamMesh.renderOrder = 4;
    foamMesh.position.y = 0.012;
    this.mesh.add(foamMesh);
  }

  /** Waves under the wake. */
  swell: ((x: number, z: number) => number) | null = null;

  reset(boat: WakeBoatState): void {
    this.history.length = 0;
    const sin = Math.sin(boat.yaw);
    const cos = Math.cos(boat.yaw);
    for (let i = 0; i < ROWS; i += 1) {
      const back = 2.2 + i * ROW_GAP;
      this.history.push({ x: boat.x - sin * back, z: boat.z - cos * back, yaw: boat.yaw, speed: boat.speed, dist: -i * ROW_GAP });
    }
    this.rebuild(0);
  }

  update(boat: WakeBoatState, _dt: number, elapsed: number): void {
    if (this.history.length < 3) {
      this.reset(boat);
      return;
    }
    const x = boat.x - Math.sin(boat.yaw) * 2.2;
    const z = boat.z - Math.cos(boat.yaw) * 2.2;
    const head = this.history[0]!;
    const fixed = this.history[1]!;
    const step = Math.hypot(x - fixed.x, z - fixed.z);
    head.x = x;
    head.z = z;
    head.yaw = boat.yaw;
    head.speed = boat.speed;
    head.dist = fixed.dist + step;
    if (step >= ROW_GAP) {
      this.history.unshift({ ...head });
      if (this.history.length > ROWS) this.history.pop();
    }
    this.rebuild(elapsed);
  }

  private rebuild(elapsed: number): void {
    const count = this.history.length;
    const headDist = this.history[0]!.dist;
    const half = LIP.length + CROSS.length - 1;
    for (let r = 0; r < ROWS; r += 1) {
      const h = this.history[Math.min(r, count - 1)]!;
      const back = Math.max(0, headDist - h.dist);
      const crest = wakeCrestOffset(back);
      const height = wakeCrestHeight(back, h.dist, h.speed);
      const fade = Math.min(1, (ROWS - 1 - r) / 14);
      const rx = Math.cos(h.yaw);
      const rz = -Math.sin(h.yaw);
      // Three looks across are enough for the slope of a wave under this row
      const wide = Math.max(2, crest + 1.6);
      const mid = this.swell ? this.swell(h.x, h.z) : 0;
      const left = this.swell ? this.swell(h.x - rx * wide, h.z - rz * wide) - mid : 0;
      const right = this.swell ? this.swell(h.x + rx * wide, h.z + rz * wide) - mid : 0;
      for (let c = 0; c < this.cols; c += 1) {
        const k = c - half;
        const side = k < 0 ? -1 : 1;
        const a = Math.abs(k);
        // From the centre to the lip in fractions, beyond that in world units
        const lat = a < CROSS.length ? (1 + CROSS[a]!) * Math.max(0, crest - 1.1) : crest + LIP[a - CROSS.length]!;
        const y = wakeProfile(lat, crest, height, back);
        const ripple = Math.sin(elapsed * 5 + h.dist * 1.7 + c * 1.1) * 0.018 * Math.min(1, h.speed / 10);
        const i = r * this.cols + c;
        this.pos.setXYZ(i, h.x + rx * lat * side, WAKE_WATER_Y + 0.03 + WAKE_REST + (y - WAKE_REST + ripple) * fade + mid + (side < 0 ? left : right) * Math.min(1.4, lat / wide), h.z + rz * lat * side);
        const s = lat - crest;
        const rim = a === half ? 0 : a === half - 1 ? 0.35 : 1;
        // Clear turquoise where light shines through the lip, deeper water in the slopes
        const glow = Math.exp(-Math.pow((s - 0.25) / 0.6, 2)) * Math.min(1, height);
        // The raised middle catches the sky, the outer face is in its own shade
        const table = s < -0.2 ? Math.min(1, (-s - 0.2) / 0.6) * Math.min(1, height) : 0;
        const deep = s > 0.7 ? Math.min(1, (s - 0.7) / 0.6) * Math.min(1, height) * Math.exp(-Math.pow((s - 1.2) / 0.9, 2)) : 0;
        this.tint.setXYZW(i, glow * 0.08 + table * 0.02, 0.2 + glow * 0.3 + table * 0.13 - deep * 0.05, 0.5 + glow * 0.2 + table * 0.1 - deep * 0.09, rim * fade * 0.95);
        const lip = Math.exp(-Math.pow((s + 0.08) / 0.3, 2)) * Math.min(1, height * 1.3);
        const wash = Math.exp(-Math.pow(lat / (0.7 + back * 0.05), 2)) * Math.exp(-back / 16);
        const spill = s < 0 && s > -1.1 ? 0.4 * height * Math.exp(-back / 20) : 0;
        this.foam.setXYZW(i, 1, 1, 1, rim * fade * Math.min(1, lip * 1.15 + wash * 1.1 + spill + 0.06) * Math.min(1, h.speed / 6));
        this.uv.setXY(i, (lat * side) / 3.2, h.dist / 3.2);
      }
    }
    this.pos.needsUpdate = true;
    this.tint.needsUpdate = true;
    this.foam.needsUpdate = true;
    this.uv.needsUpdate = true;
    this.geo.computeVertexNormals();
  }

  /** Water at a world position. Follows the real, curved track of the boat, exactly like the visible wave. */
  sampleAt(wx: number, wz: number, boat: WakeBoatState): WakeSample {
    let best = Infinity;
    let lateral = 0;
    let along = 0;
    let speed = boat.speed;
    const head = this.history[0];
    for (let i = 0; i < this.history.length - 1; i += 1) {
      const a = this.history[i]!;
      const b = this.history[i + 1]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len2 = dx * dx + dz * dz;
      if (len2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((wx - a.x) * dx + (wz - a.z) * dz) / len2));
      const px = wx - (a.x + dx * t);
      const pz = wz - (a.z + dz * t);
      const d = px * px + pz * pz;
      if (d >= best) continue;
      best = d;
      const len = Math.sqrt(len2);
      // Travel direction is from b to a; right-hand side of the boat is positive like before
      lateral = Math.sign(px * (-dz / len) + pz * (dx / len)) * Math.sqrt(d);
      along = a.dist + (b.dist - a.dist) * t;
      speed = a.speed + (b.speed - a.speed) * t;
    }
    const distBehind = head ? Math.max(0, head.dist - along) : 0;
    if (!head || distBehind < 0.6 || distBehind > (ROWS - 6) * ROW_GAP) {
      return { height: WAKE_REST, crestFactor: 0, lateralOffset: lateral, distBehind, crestSide: 0, crestOffset: wakeCrestOffset(distBehind), crestHeight: 0 };
    }
    const crestOffset = wakeCrestOffset(distBehind);
    const crestHeight = wakeCrestHeight(distBehind, along, speed);
    const s = Math.abs(lateral) - crestOffset;
    const crestFactor = Math.exp(-Math.pow(s / 1.2, 2));
    return {
      height: wakeProfile(Math.abs(lateral), crestOffset, crestHeight, distBehind),
      crestFactor,
      lateralOffset: lateral,
      distBehind,
      crestSide: crestFactor > 0.35 ? Math.sign(lateral || 1) : 0,
      crestOffset,
      crestHeight,
    };
  }

  dispose(): void {
    this.geo.dispose();
    this.foamGeo.dispose();
    (this.mesh.material as THREE.Material).dispose();
    ((this.mesh.children[0] as THREE.Mesh).material as THREE.Material).dispose();
  }
}

function getFoamTextureSafe(): THREE.Texture | null {
  return typeof document === "undefined" ? null : getFoamTexture();
}

const TRACK = 46;

/** Thin white track that the board cuts into the water. Breaks off while the rider is in the air. */
export class BoardTrail {
  readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.BufferGeometry();
  private readonly pos = new THREE.BufferAttribute(new Float32Array(TRACK * 5 * 3), 3);
  private readonly col = new THREE.BufferAttribute(new Float32Array(TRACK * 5 * 4), 4);
  private readonly uv = new THREE.BufferAttribute(new Float32Array(TRACK * 5 * 2), 2);
  private readonly points: { x: number; z: number; rx: number; rz: number; age: number; wet: number; dist: number }[] = [];

  constructor() {
    this.geo.setAttribute("position", this.pos);
    this.geo.setAttribute("color", this.col);
    this.geo.setAttribute("uv", this.uv);
    this.geo.setIndex(gridIndex(TRACK, 5));
    this.mesh = new THREE.Mesh(
      this.geo,
      new THREE.MeshBasicMaterial({ map: getFoamTextureSafe(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  /** `edge` 0..1: how hard the board is on its edge (more foam). `heightAt` gives the water height. */
  update(dt: number, x: number, z: number, wet: boolean, edge: number, heightAt: (x: number, z: number) => number, carry?: { x: number; z: number; life: number }): void {
    const p = this.points;
    for (const q of p) {
      q.age += dt;
      // On a wave the track moves along with the face instead of climbing over the crest
      if (carry) {
        q.x += carry.x * dt;
        q.z += carry.z * dt;
      }
    }
    const lasting = carry?.life ?? 2.1;
    const last = p[1];
    const from = last ?? p[0];
    const dx = from ? x - from.x : 0;
    const dz = from ? z - from.z : 0;
    const step = Math.hypot(dx, dz);
    if (step > 8) p.length = 0;
    const len = Math.max(step, 0.001);
    const live = { x, z, rx: dz / len, rz: -dx / len, age: 0, wet: wet ? 0.6 + 0.4 * edge : 0, dist: (last?.dist ?? 0) + step };
    if (p.length === 0) p.push(live, { ...live });
    else {
      p[0] = live;
      if (step > 0.42) {
        p.unshift({ ...live });
        if (p.length > TRACK) p.pop();
      }
    }
    for (let r = 0; r < TRACK; r += 1) {
      const q = p[Math.min(r, p.length - 1)]!;
      const life = Math.max(0, 1 - q.age / lasting);
      const half = 0.16 + q.age * 0.5;
      const y = q.wet > 0 && life > 0 ? heightAt(q.x, q.z) + 0.05 : WAKE_WATER_Y;
      for (let c = 0; c < 5; c += 1) {
        const u = c / 2 - 1;
        const i = r * 5 + c;
        // Two little lips left and right, darker water between them
        const lip = Math.abs(u) === 0.5 ? 1 : u === 0 ? 0.55 * Math.exp(-q.age * 3) : 0;
        this.pos.setXYZ(i, q.x + q.rx * u * half * 1.6, y + (Math.abs(u) === 0.5 ? 0.07 * life : 0), q.z + q.rz * u * half * 1.6);
        this.col.setXYZW(i, 1, 1, 1, lip * life * q.wet);
        this.uv.setXY(i, u * half, q.dist / 1.7);
      }
    }
    this.pos.needsUpdate = true;
    this.col.needsUpdate = true;
    this.uv.needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
