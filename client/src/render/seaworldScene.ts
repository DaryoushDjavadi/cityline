/**
 * Inside the Meereswelt: a hall with one big tank, a glass tunnel right through it, and the fish the divers kept.
 * World units like in the city (a person is about 1.8 tall). The water surface is y = 0, the floor of the hall y = FLOOR.
 */
import * as THREE from "three";

import { speciesById, type Species, type TankFish } from "../../../shared/src/index.ts";
import {
  SHAPE, PATTERN, amphoraGeometry, bellGeometry, caustics, chestGeometry, clamGeometry, coralBrain, coralBranch, coralFan, coralTubes,
  fishGeometry, grassClump, kelpGeometry, merged, part, rayGeometry, rockGeometry, uwMaterial, type Shared,
} from "./diveScene.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { defaultAvatarForSeed } from "../ui/avatarConfig.ts";
import { STYLE } from "./modelStyle.ts";
import { PointPool } from "./surfWaves.ts";
import { walkGait, type Gait } from "../walk/walkBody.ts";

export const FLOOR = -7;
const TANK_X = 13;
const TANK_Z = 6;
const SAND = -6.75;
/** Half width of the walkway in the tunnel, radius of its glass, height where the arch begins. */
const TUNNEL = 1.7;
const ARCH_FROM = FLOOR + 1.3;
const HALL_X = 17;
const FRONT = 17;
const BACK = -15;
const CEILING = 7.5;

export type SeaView = "walk" | "over" | "swim" | "fish";

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const turn = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Swimmer {
  fish: TankFish;
  sp: Species;
  root: THREE.Group;
  mat: THREE.ShaderMaterial;
  len: number;
  a: number;
  b: number;
  c: number;
  w: number;
  low: number;
  yaw: number;
  pitch: number;
  happy: number;
  /** Coming in: seconds since the show began it left the script (−1 = still in it), and where that was. */
  arriving: boolean;
  from: THREE.Vector3;
  free: number;
}

interface Visitor {
  rig: THREE.Group;
  gait: Gait;
  /** Corner points of the round; null = stands there and looks. */
  way: [number, number][] | null;
  leg: number;
  wait: number;
  seed: number;
}

/** Times of the moving-in show, in seconds. */
const T = { tip: 1.9, drop: 2.3, water: 3.15, down: 4.6, loop: 6.2, pose: 7.4, end: 10.4 };
const BUCKET = new THREE.Vector3(6.4, 2.5, 2.6);
const SPLASH = new THREE.Vector3(5.1, 0, 2.6);
const POSE = new THREE.Vector3(7.4, -2.7, 2.3);

export function seaBlocked(x: number, z: number, r = 0.4): boolean {
  if (Math.abs(x) > HALL_X - 0.4 - r || z > FRONT - 0.5 - r || z < BACK + 0.5 + r) return true;
  if (Math.abs(z) < TANK_Z + 0.5 + r && Math.abs(x) < TANK_X + 0.5 + r) return Math.abs(x) > TUNNEL - 0.1 - r;
  // Benches and planters
  return [[-6, 11.2], [6, 11.2], [-6, -11], [6, -11]].some(([bx, bz]) => Math.abs(x - bx!) < 1.5 + r && Math.abs(z - bz!) < 0.5 + r);
}

/** May a diver (or the camera behind one) be here? */
export const tankBlocked = (x: number, z: number): boolean => Math.abs(x) > TANK_X - 0.7 || Math.abs(z) > TANK_Z - 0.7;
/** Lowest place for a diver: the sand, or above the tunnel. */
export const tankFloor = (x: number): number => (Math.abs(x) < TUNNEL + 0.8 ? ARCH_FROM + TUNNEL + 0.7 : SAND + 0.6);

export class SeaworldScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.08, 120);
  readonly people = new THREE.Group();
  view: SeaView = "walk";
  chosen = -1;
  /** Seconds into the moving-in show, −1 = none. */
  show = -1;
  private readonly swimmers: Swimmer[] = [];
  private readonly shared: Shared = {
    uTime: { value: 0 },
    uCamPos: { value: new THREE.Vector3() },
    uFogTop: { value: new THREE.Color(0x5fc4d6) },
    uFogDeep: { value: new THREE.Color(0x145a7c) },
    uDensity: { value: 0.3 },
    uCaustTex: { value: caustics() },
    uCaust: { value: 0.75 },
  };
  private readonly clock0 = Date.now() / 1000 % 100000;
  private time = 0;
  private readonly visitors: Visitor[] = [];
  private readonly drops = new PointPool(90, 0.22, 0.95, 7, 0.4, -0.3);
  private readonly bubbles: THREE.Points;
  private readonly bubbleAt: { x: number; y: number; z: number; v: number; s: number; held: boolean }[] = [];
  private readonly hearts: { sprite: THREE.Sprite; life: number; vx: number }[] = [];
  private readonly bucket: THREE.Group;
  private readonly rope: THREE.Mesh;
  private heartIn = 0;
  private readonly eye = new THREE.Vector3(0, FLOOR + 1.7, 14);
  private readonly look = new THREE.Vector3(0, -3.5, 0);
  private readonly wantEye = new THREE.Vector3();
  private readonly wantLook = new THREE.Vector3();
  private readonly lookEuler = new THREE.Euler();
  private jump = true;
  /** Turning and zooming around the tank or a fish. */
  private readonly orbit = { over: { yaw: 0.55, pitch: 0.2, dist: 17 }, fish: { yaw: 0.35, pitch: 0.1, dist: 1 } };
  private readonly v = new THREE.Vector3();
  private readonly v2 = new THREE.Vector3();
  private readonly showFish: Swimmer[] = [];
  private splashed = false;

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly low: boolean, book: Record<string, number>) {
    this.scene.background = new THREE.Color(0x2d3f4c);
    this.scene.add(this.people);
    this.buildHall();
    this.buildTank(book);
    const count = low ? 70 : 130;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(count), 1));
    this.bubbles = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } },
      vertexShader: `attribute float aSize; uniform float uScale; varying float vA;
        void main(){ vec4 mv = viewMatrix * vec4(position, 1.0); vA = step(0.001, aSize); gl_PointSize = uScale * aSize / max(-mv.z, 0.2); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA;
        void main(){ float r = length(gl_PointCoord - 0.5); float ring = smoothstep(0.5, 0.38, r) * (0.3 + 0.7 * smoothstep(0.2, 0.42, r)); float hi = smoothstep(0.16, 0.0, length(gl_PointCoord - vec2(0.36, 0.34))); float a = (ring * 0.55 + hi) * vA; gl_FragColor = vec4(vec3(0.85, 0.98, 1.0) * a, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }));
    this.bubbles.frustumCulled = false;
    this.bubbles.renderOrder = 4;
    this.scene.add(this.bubbles, this.drops.points);
    // Five air stones on the ground and spare ones for splashes and hearts of joy
    const rand = mulberry(8);
    for (let k = 0; k < count; k += 1) this.bubbleAt.push({ x: 0, y: rand() * SAND, z: 0, v: 0.8 + rand() * 0.7, s: 0.05 + rand() * 0.07, held: k >= count - 40 });
    for (const b of this.bubbleAt) this.startBubble(b);
    for (const b of this.bubbleAt) if (b.held) b.s = 0;
    [this.bucket, this.rope] = this.buildBucket();
    const heart = heartTexture();
    for (let k = 0; k < 10; k += 1) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: heart, transparent: true, depthWrite: false, toneMapped: false }));
      sprite.visible = false;
      sprite.renderOrder = 5;
      this.hearts.push({ sprite, life: 0, vx: 0 });
      this.scene.add(sprite);
    }
    this.buildVisitors();
  }

  // ------------------------------------------------------------ hall

  private buildHall(): void {
    const wallMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const parts: THREE.BufferGeometry[] = [];
    const box = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, ry = 0): void => {
      parts.push(part(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z), color, 0.02));
    };
    const cyl = (x: number, y: number, z: number, r: number, h: number, color: number, r2 = r): void => {
      parts.push(part(new THREE.CylinderGeometry(r2, r, h, 14).translate(x, y, z), color, 0.03));
    };
    // Floor: warm boards, a red runner to the tunnel with cream edges
    for (let k = 0; k < 17; k += 1) box(-16 + k * 2, FLOOR - 0.1, (FRONT + BACK) / 2, 1.97, 0.2, FRONT - BACK, k % 2 ? 0xc08a58 : 0xb57f4e);
    for (const [z, d] of [[(FRONT + TANK_Z) / 2, FRONT - TANK_Z], [(BACK - TANK_Z) / 2, -BACK - TANK_Z]] as const) {
      box(0, FLOOR + 0.01, z, 3.2, 0.04, d, STYLE.brick);
      for (const x of [-1.7, 1.7]) box(x, FLOOR + 0.012, z, 0.2, 0.05, d, STYLE.cream);
    }
    box(0, FLOOR + 0.0, 0, TUNNEL * 2, 0.06, TANK_Z * 2 + 1, 0x8e5f3a);
    // Walls: teal wainscot, cream above, a yellow line between them
    for (const [x, z, w, d] of [[0, FRONT, HALL_X * 2, 0.5], [0, BACK, HALL_X * 2, 0.5], [-HALL_X, 1, 0.5, FRONT - BACK], [HALL_X, 1, 0.5, FRONT - BACK]] as const) {
      const inX = x === 0 ? 0 : -Math.sign(x) * 0.12;
      const inZ = z === 1 ? 0 : -Math.sign(z) * 0.12;
      box(x, (FLOOR + CEILING) / 2, z, w, CEILING - FLOOR, d, 0xf1e3c8);
      box(x + inX, FLOOR + 1.3, z + inZ, w, 2.6, d, STYLE.teal);
      box(x + inX * 1.6, FLOOR + 2.7, z + inZ * 1.6, w, 0.2, d, STYLE.yellow);
      box(x + inX * 1.8, FLOOR + 0.2, z + inZ * 1.8, w, 0.4, d, STYLE.plum);
    }
    // Wainscot boards
    for (let x = -16; x <= 16; x += 2) for (const z of [FRONT - 0.4, BACK + 0.4]) box(x, FLOOR + 1.45, z, 0.12, 2.3, 0.1, 0x25807f);
    for (let z = BACK + 1; z < FRONT; z += 2) for (const x of [HALL_X - 0.4, -HALL_X + 0.4]) box(x, FLOOR + 1.45, z, 0.1, 2.3, 0.12, 0x25807f);
    // Windows high up
    const sky: THREE.BufferGeometry[] = [];
    for (const z of [-10, -3, 4, 11]) for (const side of [-1, 1]) {
      const x = side * (HALL_X - 0.3);
      sky.push(part(new THREE.BoxGeometry(0.08, 3.6, 3.4).translate(x, 2, z), 0xbfe6f2, 0));
      box(x - side * 0.03, 2, z, 0.16, 3.8, 0.16, STYLE.white);
      box(x - side * 0.03, 2, z, 0.16, 0.16, 3.6, STYLE.white);
      box(x - side * 0.05, 0.05, z, 0.5, 0.22, 4, STYLE.white);
      for (const [dy, dz, h, d] of [[1.9, 0, 0.2, 3.8], [0, 1.8, 4, 0.2], [0, -1.8, 4, 0.2]] as const) box(x - side * 0.05, 2 + dy, z + dz, 0.24, h, d, STYLE.white);
    }
    // Door in the front wall, map of the sea beside it
    box(0, FLOOR + 1.9, FRONT - 0.35, 4.4, 3.8, 0.24, STYLE.brick);
    for (const x of [-0.95, 0.95]) {
      box(x, FLOOR + 1.7, FRONT - 0.5, 1.8, 3.3, 0.12, STYLE.ochre);
      sky.push(part(new THREE.BoxGeometry(1.2, 1.4, 0.06).translate(x, FLOOR + 2.3, FRONT - 0.58), 0xbfe6f2, 0));
      box(x * 0.25, FLOOR + 1.6, FRONT - 0.62, 0.08, 0.6, 0.12, STYLE.plum);
    }
    // Roof beams and the lamps that hang from them
    box(0, CEILING + 0.1, 1, HALL_X * 2, 0.2, FRONT - BACK, 0xe6cfa6);
    for (let z = BACK + 3; z < FRONT; z += 4.4) box(0, CEILING - 0.3, z, HALL_X * 2, 0.6, 0.5, STYLE.wood);
    const lampParts: THREE.BufferGeometry[] = [];
    for (const [x, z] of [[-9, 11.5], [0, 11.5], [9, 11.5], [-9, -10.5], [0, -10.5], [9, -10.5]] as const) {
      cyl(x, 4.7, z, 0.04, 5.4, STYLE.plum);
      cyl(x, 1.9, z, 0.95, 0.6, STYLE.brick, 0.25);
      lampParts.push(part(new THREE.SphereGeometry(0.42, 12, 8).translate(x, 1.55, z), 0xffe2a0, 0));
    }
    // Tank: plinth, corner posts, upper beam
    for (const z of [-TANK_Z - 0.25, TANK_Z + 0.25]) {
      for (const side of [-1, 1]) {
        const mid = side * (TANK_X + TUNNEL + 0.4) / 2 + side * 0.05;
        const w = TANK_X - TUNNEL + 0.2;
        box(mid, FLOOR + 0.2, z, w, 0.4, 0.7, STYLE.plum);
        box(mid, FLOOR + 0.45, z + Math.sign(z) * 0.02, w, 0.14, 0.8, STYLE.yellow);
      }
      box(0, 0.45, z, TANK_X * 2 + 1.4, 1.1, 0.6, STYLE.teal);
      box(0, 1.05, z, TANK_X * 2 + 1.6, 0.16, 0.8, STYLE.white);
      box(0, -0.12, z, TANK_X * 2 + 1.5, 0.12, 0.7, STYLE.yellow);
      for (const x of [-TANK_X - 0.25, TANK_X + 0.25]) box(x, -3, z, 0.8, 8.1, 0.8, STYLE.white);
      for (const x of [-6.6, 6.6]) box(x, -3.4, z + Math.sign(z) * 0.1, 0.22, 6.6, 0.3, STYLE.white);
    }
    for (const x of [-TANK_X - 0.25, TANK_X + 0.25]) {
      box(x, FLOOR + 0.2, 0, 0.7, 0.4, TANK_Z * 2, STYLE.plum);
      box(x, FLOOR + 0.45, 0, 0.8, 0.14, TANK_Z * 2, STYLE.yellow);
      box(x, 0.45, 0, 0.6, 1.1, TANK_Z * 2, STYLE.teal);
      box(x, 1.05, 0, 0.8, 0.16, TANK_Z * 2 + 0.6, STYLE.white);
    }
    // Tunnel mouths and ribs
    const rib = (z: number, r: number, thick: number, color: number): void => {
      const arc = new THREE.TorusGeometry(r, thick, 6, 20, Math.PI).translate(0, ARCH_FROM, z);
      parts.push(part(arc, color, 0.02));
      for (const x of [-r, r]) cyl(x, (ARCH_FROM + FLOOR) / 2, z, thick, ARCH_FROM - FLOOR, color);
    };
    for (const z of [-TANK_Z - 0.3, TANK_Z + 0.3]) rib(z, TUNNEL + 0.18, 0.3, STYLE.brick);
    for (const z of [-3, 0, 3]) rib(z, TUNNEL + 0.03, 0.07, STYLE.white);
    // Benches with planters beside them
    for (const z of [11.2, -11]) for (const x of [-6, 6]) {
      box(x, FLOOR + 0.55, z, 2.8, 0.14, 0.9, STYLE.wood);
      for (const dx of [-1.1, 1.1]) box(x + dx, FLOOR + 0.27, z, 0.2, 0.5, 0.7, STYLE.plum);
    }
    for (const [x, z] of [[-15.4, 15.4], [15.4, 15.4], [-15.4, -13.4], [15.4, -13.4]] as const) {
      cyl(x, FLOOR + 0.5, z, 0.5, 1, STYLE.brick, 0.65);
      for (let k = 0; k < 9; k += 1) {
        const a = k * 2.4;
        const leaf = new THREE.ConeGeometry(0.2, 1.9, 4).translate(0, 0.95, 0).rotateZ(0.35 + (k % 3) * 0.18).rotateY(a).translate(x, FLOOR + 0.9, z);
        parts.push(part(leaf, k % 2 ? STYLE.leaf : 0x3f7a3a, 0.08));
      }
    }
    // Boards that tell about the sea
    for (const [k, x] of [-11.5, -7, 7, 11.5].entries()) {
      box(x, FLOOR + 4.7, FRONT - 0.34, 3.4, 2.3, 0.14, STYLE.wood);
      box(x, FLOOR + 4.7, FRONT - 0.42, 3.1, 2.0, 0.1, [0x7cc4dc, STYLE.yellow, STYLE.tile, 0x8fc4bb][k]!);
      const fish = new THREE.CylinderGeometry(0.75, 0.75, 0.08, 16).rotateX(Math.PI / 2).scale(1, 0.55, 1).translate(x, FLOOR + 4.7, FRONT - 0.5);
      parts.push(part(fish, STYLE.white, 0));
      parts.push(part(new THREE.ConeGeometry(0.42, 0.6, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.12).translate(x + 0.95, FLOOR + 4.7, FRONT - 0.5), STYLE.white, 0));
    }
    this.scene.add(new THREE.Mesh(merged(parts.map(bare)), wallMat));
    const bright = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.scene.add(new THREE.Mesh(merged([...sky, ...lampParts].map(bare)), bright));
    // The sign on the beam
    for (const [z, ry] of [[TANK_Z + 0.57, 0], [-TANK_Z - 0.57, Math.PI]] as const) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 0.92), new THREE.MeshBasicMaterial({ map: signTexture("MEERESWELT"), transparent: true }));
      sign.position.set(0, 0.46, z);
      sign.rotation.y = ry;
      this.scene.add(sign);
    }
    this.scene.add(new THREE.HemisphereLight(0xfff0dc, 0xb98e66, 2.0));
    const sun = new THREE.DirectionalLight(0xffdcae, 1.5);
    sun.position.set(12, 14, 16);
    const glow = new THREE.PointLight(0x7fe0ff, 26, 26, 1.7);
    glow.position.set(0, -3, 9.5);
    const glow2 = glow.clone();
    glow2.position.z = -9.5;
    this.scene.add(sun, glow, glow2);
  }

  // ------------------------------------------------------------ tank

  private buildTank(book: Record<string, number>): void {
    const s = this.shared;
    // Sand on both sides of the tunnel
    for (const side of [-1, 1]) {
      const w = TANK_X - TUNNEL - 0.05;
      const sand = new THREE.PlaneGeometry(w, TANK_Z * 2, 24, 22).rotateX(-Math.PI / 2).translate(side * (TUNNEL + 0.05 + w / 2), 0, 0);
      const p = sand.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i += 1) p.setY(i, this.sandAt(p.getX(i), p.getZ(i)));
      sand.computeVertexNormals();
      this.scene.add(new THREE.Mesh(sand, uwMaterial(s, { color: 0xe6cf9c })));
    }
    // Ripples of the surface, seen from above and below
    const top = new THREE.Mesh(new THREE.PlaneGeometry(TANK_X * 2, TANK_Z * 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { uTime: s.uTime, uCaustTex: s.uCaustTex },
      vertexShader: `varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 vW; uniform float uTime; uniform sampler2D uCaustTex;
        void main(){ float a = texture2D(uCaustTex, vW.xz * 0.09 + vec2(uTime * 0.02, uTime * 0.013)).r; float b = texture2D(uCaustTex, vW.xz * 0.07 - vec2(uTime * 0.017, uTime * 0.02)).r; float c = a * b * 2.2 + 0.25 * (a + b);
          gl_FragColor = vec4(mix(vec3(0.05, 0.4, 0.55), vec3(0.62, 0.92, 0.97), clamp(c * 0.85 - 0.08, 0.0, 1.0)), 0.62 + 0.25 * clamp(c, 0.0, 1.0));
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    top.renderOrder = 3;
    this.scene.add(top);
    // Glass
    const glass = new THREE.MeshBasicMaterial({ map: glareTexture(), transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending });
    // Water has a colour of its own: a veil on every side, whoever looks through two of them sees more of it
    const veil = new THREE.MeshBasicMaterial({ color: 0x1f8fae, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
    for (const z of [-TANK_Z + 0.03, TANK_Z - 0.03]) for (const side of [-1, 1]) {
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(TANK_X - TUNNEL, -FLOOR), veil);
      sheet.position.set(side * (TANK_X + TUNNEL) / 2, FLOOR / 2, z);
      sheet.renderOrder = 5;
      this.scene.add(sheet);
    }
    for (const z of [-TANK_Z + 0.03, TANK_Z - 0.03]) {
      // Above the mouth of the tunnel, cut out along its arch
      const over = new THREE.Shape();
      over.moveTo(-TUNNEL, 0);
      over.lineTo(-TUNNEL, ARCH_FROM);
      over.absarc(0, ARCH_FROM, TUNNEL, Math.PI, 0, true);
      over.lineTo(TUNNEL, 0);
      const sheet = new THREE.Mesh(new THREE.ShapeGeometry(over, 14), veil);
      sheet.position.z = z;
      sheet.renderOrder = 5;
      this.scene.add(sheet);
    }
    for (const x of [-TANK_X + 0.03, TANK_X - 0.03]) {
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(TANK_Z * 2, -FLOOR).rotateY(Math.PI / 2), veil);
      sheet.position.set(x, FLOOR / 2, 0);
      sheet.renderOrder = 5;
      this.scene.add(sheet);
    }
    for (const z of [-TANK_Z, TANK_Z]) for (const side of [-1, 1]) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(TANK_X - TUNNEL, -FLOOR), glass);
      pane.position.set(side * (TANK_X + TUNNEL) / 2, FLOOR / 2, z);
      pane.renderOrder = 6;
      this.scene.add(pane);
    }
    for (const x of [-TANK_X, TANK_X]) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(TANK_Z * 2, -FLOOR), glass);
      pane.position.set(x, FLOOR / 2, 0);
      pane.rotation.y = Math.PI / 2;
      pane.renderOrder = 6;
      this.scene.add(pane);
    }
    const tube = new THREE.CylinderGeometry(TUNNEL, TUNNEL, TANK_Z * 2, 24, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(0, ARCH_FROM, 0);
    const arch = new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ color: 0x9fe4f4, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }));
    arch.renderOrder = 6;
    this.scene.add(arch);
    for (const x of [-TUNNEL, TUNNEL]) {
      const side = new THREE.Mesh(new THREE.PlaneGeometry(TANK_Z * 2, ARCH_FROM - FLOOR).rotateY(Math.PI / 2).translate(x, (ARCH_FROM + FLOOR) / 2, 0), arch.material);
      side.renderOrder = 6;
      this.scene.add(side);
    }
    // Rocks, corals, weed
    const rand = mulberry(4711);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const place = (x: number, z: number, sx: number, sy: number, sink: number): THREE.Matrix4 => {
      q.setFromEuler(e.set((rand() - 0.5) * 0.3, rand() * 6.28, (rand() - 0.5) * 0.3));
      return m.clone().compose(new THREE.Vector3(x, this.sandAt(x, z) - sink, z), q, new THREE.Vector3(sx, sy, sx));
    };
    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], colors?: THREE.Color[]): void => {
      if (list.length === 0) return;
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((mm, i) => {
        mesh.setMatrixAt(i, mm);
        if (colors) mesh.setColorAt(i, colors[i]!);
      });
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    };
    const rocks: THREE.Matrix4[] = [];
    const rockColors: THREE.Color[] = [];
    const corals: THREE.Matrix4[][] = [[], [], [], []];
    const coralColors: THREE.Color[][] = [[], [], [], []];
    const grass: THREE.Matrix4[] = [];
    const kelp: THREE.Matrix4[] = [];
    // Three reefs a side with paths of sand between them
    for (const [rx, rz, big] of [[-9.6, 0.4, 1.5], [-5.2, -2.8, 1.05], [-4.6, 3.1, 0.75], [9.4, -1.2, 1.6], [5.0, 2.6, 0.85], [5.6, -3.4, 1.05]] as const) {
      for (let k = 0; k < 7; k += 1) {
        const a = rand() * 6.28;
        const r = Math.sqrt(rand()) * 1.5 * big;
        const size = (0.55 + rand() * 0.7) * big * (1.25 - r * 0.25);
        rocks.push(place(rx + Math.cos(a) * r, rz + Math.sin(a) * r * 0.7, size, size * (0.8 + rand() * 0.6), 0.1));
        rockColors.push(new THREE.Color(rand() < 0.4 ? 0x8b7a68 : 0x7d7468).multiplyScalar(0.9 + rand() * 0.4));
      }
      for (let k = 0; k < (this.low ? 7 : 12); k += 1) {
        const a = rand() * 6.28;
        const r = (0.9 + rand() * 1.1) * big;
        const kind = Math.floor(rand() * 4);
        const size = (0.55 + rand() * 0.6) * (0.7 + big * 0.35);
        const cx = clamp(rx + Math.cos(a) * r, -12.2, 12.2);
        if (Math.abs(cx) < TUNNEL + 0.7) continue;
        corals[kind]!.push(place(cx, clamp(rz + Math.sin(a) * r * 0.8, -5.2, 5.2), size, size * (0.9 + rand() * 0.5), 0.05));
        coralColors[kind]!.push(new THREE.Color([0xf0637a, 0xf5a83a, 0xb06ad0, 0xf7d25a, 0xff8f5a, 0x5ac8b0][Math.floor(rand() * 6)]!));
      }
    }
    for (let k = 0; k < (this.low ? 40 : 80); k += 1) {
      const x = (rand() < 0.5 ? -1 : 1) * (TUNNEL + 0.8 + rand() * (TANK_X - TUNNEL - 1.6));
      const z = (rand() - 0.5) * 10.6;
      grass.push(place(x, z, 0.5 + rand() * 0.5, 0.55 + rand() * 0.6, 0));
    }
    for (const [x, z] of [[-11.8, -4.4], [-11.2, -3.6], [-7.4, -4.6], [11.8, 3.8], [11.2, 4.5], [11.6, -4.6], [3.4, -4.7], [-3.2, -4.8], [-11.9, 4.4]] as const) kelp.push(place(x, z, 1.4, 3.2 + rand() * 2, 0));
    inst(rockGeometry(77), uwMaterial(s, { defines: { ROCK: "" } }), rocks, rockColors);
    inst(grassClump(9, 17), uwMaterial(s, { vertexColors: true, defines: { SWAY: "" }, side: THREE.DoubleSide }), grass);
    inst(kelpGeometry(5), uwMaterial(s, { vertexColors: true, defines: { SWAY: "" }, side: THREE.DoubleSide, glow: 0.06 }), kelp);
    [coralBranch(), coralBrain(), coralFan(), coralTubes()].forEach((geo, k) => inst(geo, uwMaterial(s, { vertexColors: true, glow: 0.16, side: k >= 2 ? THREE.DoubleSide : THREE.FrontSide, defines: k === 2 ? { LACE: "" } : {} }), corals[k]!, coralColors[k]!));
    // What the divers brought up lies between the reefs
    const finds: [string, THREE.BufferGeometry, number, number, number, number, number][] = [
      ["truhe", chestGeometry(), -7.2, 1.9, 1.1, 0.4, 0], ["amphore", amphoraGeometry(), 7.4, 0.9, 1.1, 1.2, 0.5], ["amphore", amphoraGeometry(), 8.1, 1.4, 0.9, 2.6, 1.3], ["glocke", bellGeometry(), -7.6, -1.4, 1.2, 0.6, 0.3], ["perle", clamGeometry(), 3.4, -0.6, 0.9, -0.4, 0],
    ];
    for (const [id, geo, x, z, size, ry, rz] of finds) {
      if (id !== "truhe" && !(book[id]! > 0)) continue;
      const mesh = new THREE.Mesh(geo, uwMaterial(s, { vertexColors: true, glow: 0.1 }));
      mesh.position.set(x, this.sandAt(x, z) + (id === "amphore" ? 0.25 : -0.05), z);
      mesh.rotation.set(0.05, ry, rz, "YXZ");
      mesh.scale.setScalar(size);
      this.scene.add(mesh);
    }
  }

  private sandAt(x: number, z: number): number {
    return SAND + Math.sin(x * 0.9 + z * 0.4) * 0.09 + Math.sin(z * 1.3 - x * 0.35) * 0.08;
  }

  private buildBucket(): [THREE.Group, THREE.Mesh] {
    const group = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });
    const body = new THREE.Mesh(merged([
      part(new THREE.CylinderGeometry(0.98, 0.72, 1.3, 16, 1, true).translate(0, -0.65, 0), STYLE.brick),
      part(new THREE.CircleGeometry(0.72, 16).rotateX(-Math.PI / 2).translate(0, -1.28, 0), 0x9c2f1b),
      part(new THREE.TorusGeometry(0.99, 0.07, 6, 20).rotateX(Math.PI / 2), STYLE.white),
      part(new THREE.CylinderGeometry(0.92, 0.88, 0.24, 16, 1, true).translate(0, -0.5, 0).scale(1.02, 1, 1.02), STYLE.yellow),
      part(new THREE.TorusGeometry(1.02, 0.045, 5, 16, Math.PI), STYLE.plum),
      part(new THREE.TorusGeometry(0.16, 0.05, 5, 10).translate(0, 1.18, 0), STYLE.yellow),
    ].map(bare)), mat);
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.93, 18).rotateX(-Math.PI / 2).translate(0, -0.2, 0), new THREE.MeshBasicMaterial({ color: 0x6fd0e6 }));
    water.name = "water";
    group.add(body, water);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 5).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: STYLE.plum }));
    group.visible = rope.visible = false;
    this.scene.add(group, rope);
    return [group, rope];
  }

  // ------------------------------------------------------------ visitors

  private buildVisitors(): void {
    const stand: [number, number, number][] = [[-8.6, 7.7, Math.PI], [-7.6, 7.9, Math.PI + 0.3], [9.8, -7.6, 0.2], [4.4, 7.8, Math.PI - 0.2]];
    const rounds: [number, number][][] = [[[0, 14], [0, -9], [-10, -9], [-15, -8], [-15, 9], [-10, 13.5]], [[12, 13.5], [15, 9], [15, -8], [9, -13], [0.2, -9], [0.2, 9.5]]];
    const add = (seed: number, way: [number, number][] | null, x: number, z: number, yaw: number, size: number): void => {
      const rig = buildAvatarRig(defaultAvatarForSeed(`meereswelt-${seed}`), { articulated: true, detail: this.low ? 0.5 : 0.7 });
      rig.position.set(x, FLOOR, z);
      rig.rotation.y = yaw;
      rig.scale.setScalar(size);
      const root = new THREE.Group();
      root.add(rig);
      this.scene.add(root);
      this.visitors.push({ rig, gait: { stride: seed, pace: 0 }, way, leg: 1, wait: 0, seed });
    };
    stand.slice(0, this.low ? 2 : 4).forEach(([x, z, yaw], k) => add(k + 1, null, x, z, yaw, k === 1 ? 0.8 : 1.1));
    rounds.slice(0, this.low ? 1 : 2).forEach((way, k) => add(k + 11, way, way[0]![0], way[0]![1], 0, 1.1));
  }

  private stepVisitors(dt: number): void {
    for (const v of this.visitors) {
      const { rig } = v;
      let speed = 0;
      if (v.way) {
        v.wait -= dt;
        const [tx, tz] = v.way[v.leg]!;
        const dx = tx - rig.position.x;
        const dz = tz - rig.position.z;
        const d = Math.hypot(dx, dz);
        if (v.wait <= 0) {
          if (d < 0.25) {
            v.leg = (v.leg + 1) % v.way.length;
            if (v.leg % 2 === 0) v.wait = 3 + ((v.seed * 7 + v.leg * 3) % 4);
          } else {
            speed = 1.3;
            rig.position.x += (dx / d) * speed * dt;
            rig.position.z += (dz / d) * speed * dt;
            rig.rotation.y += turn(Math.atan2(dx, dz) - rig.rotation.y) * Math.min(1, dt * 5);
          }
        } else rig.rotation.y += turn(Math.atan2(-rig.position.x, -rig.position.z) - rig.rotation.y) * Math.min(1, dt * 2);
      }
      const { x, z } = rig.position;
      walkGait(rig, v.gait, speed, dt);
      rig.position.set(x, FLOOR + rig.position.y, z);
      // Nobody walks through the picture with the back of their head
      rig.visible = Math.hypot(this.camera.position.x - x, this.camera.position.z - z) > 1.6;
      if (!v.way) {
        // Point at a fish now and then
        const arm = (rig.userData as Record<string, THREE.Object3D | undefined>).rightArm;
        const up = smooth(0.55, 0.8, Math.sin(this.time * 0.45 + v.seed * 2));
        if (arm && up > 0) arm.rotation.x -= up * 1.5;
      }
    }
  }

  // ------------------------------------------------------------ fish

  /** Fish of the city; ids in `arriving` move in with the show. */
  sync(tank: readonly TankFish[], arriving: readonly number[] = []): void {
    for (let i = this.swimmers.length - 1; i >= 0; i -= 1) {
      const s = this.swimmers[i]!;
      if (tank.some((fish) => fish.id === s.fish.id && fish.species === s.fish.species)) continue;
      this.scene.remove(s.root);
      disposeObject3D(s.root);
      this.swimmers.splice(i, 1);
    }
    for (const fish of tank) {
      if (this.swimmers.some((s) => s.fish.id === fish.id)) continue;
      const sp = speciesById(fish.species);
      if (sp) this.swimmers.push(this.makeFish(fish, sp, arriving.includes(fish.id)));
    }
  }

  get fish(): readonly TankFish[] {
    return this.swimmers.map((s) => s.fish);
  }

  private makeFish(fish: TankFish, sp: Species, arriving: boolean): Swimmer {
    const ray = sp.id === "rochen";
    const geo = (ray ? rayGeometry() : fishGeometry()).clone();
    const rand = mulberry(fish.id * 7919 + 13);
    const phase = new Float32Array(geo.getAttribute("position").count * 2);
    const p0 = rand() * 6.28;
    const p1 = ray ? 1.6 : 6 + sp.speed * 3;
    for (let i = 0; i < phase.length; i += 2) {
      phase[i] = p0;
      phase[i + 1] = p1;
    }
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 2));
    const mat = uwMaterial(this.shared, { color: sp.color, accent: sp.accent, pattern: PATTERN[sp.id] ?? 0, glow: 0.14, defines: ray ? { FLAP: "" } : { WIGGLE: "", BELLY: "", FACE: "" }, side: THREE.DoubleSide });
    mat.uniforms.uHappy = { value: 0 };
    const len = 0.5 + sp.size * 0.8;
    const mesh = new THREE.Mesh(geo, mat);
    const shape = SHAPE[sp.id] ?? [1, 1, 1];
    mesh.scale.set(shape[0] * len, shape[1] * len, shape[2] * len);
    const root = new THREE.Group();
    root.rotation.order = "YXZ";
    root.add(mesh);
    this.scene.add(root);
    // Fish of one kind keep close together
    let kin = 0;
    for (const ch of sp.id) kin = (kin * 31 + ch.charCodeAt(0)) % 997;
    const low = sp.id === "rochen" ? -5.6 : sp.id === "seeteufel" ? -5.9 : sp.band === "shallow" ? -1.6 - rand() * 1.6 : sp.band === "mid" ? -2.6 - rand() * 1.8 : -3.6 - rand() * 1.5;
    const s: Swimmer = {
      fish, sp, root, mat, len, low, a: (kin % 63) / 10 + rand() * 0.5, b: (kin % 41) / 6.5 + rand() * 1.6, c: rand() * 6.28, w: 0.05 + sp.speed * 0.045,
      yaw: 0, pitch: 0, happy: 0, arriving, from: new THREE.Vector3(), free: arriving ? -1 : 9,
    };
    if (!arriving) this.path(s, this.clock0 + this.time, root.position);
    else root.visible = false;
    return s;
  }

  /** Where a fish swims by itself: wide rounds through the tank, over the tunnel. */
  private path(s: Swimmer, t: number, out: THREE.Vector3): THREE.Vector3 {
    const room = 0.35 + s.len * 0.45;
    const x = (TANK_X - 0.6 - room) * Math.sin(s.w * t + s.a);
    const z = (TANK_Z - 0.5 - room) * (0.72 * Math.sin(s.w * 1.7 * t + s.b) + 0.24 * Math.sin(s.w * 3.1 * t + s.c));
    let y = s.low + 0.55 * Math.sin(s.w * 2.3 * t + s.c);
    // Reefs and the tunnel are in the way of the deep ones
    const over = 1 - smooth(TUNNEL + 0.7 + room, TUNNEL + 3.6 + room, Math.abs(x));
    y += Math.max(0, ARCH_FROM + TUNNEL + 0.35 + room * 0.6 - y) * over;
    return out.set(x, clamp(y, SAND + 0.45 + room * 0.4, -0.45 - room * 0.4), z);
  }

  private stepFish(dt: number): void {
    const t = this.clock0 + this.time;
    for (const s of this.swimmers) {
      if (s.arriving) continue;
      const here = this.path(s, t, this.v);
      const next = this.path(s, t + 0.08, this.v2);
      if (s.free < 3) {
        // Out of the show and into its own round
        s.free += dt;
        const k = smooth(0, 3, s.free);
        here.lerpVectors(s.from, here, k);
        next.lerpVectors(s.from, next, smooth(0, 3, s.free + 0.08));
      }
      const dx = next.x - here.x;
      const dy = next.y - here.y;
      const dz = next.z - here.z;
      s.root.position.copy(here);
      const flat = Math.hypot(dx, dz);
      if (flat > 0.0005) {
        const swing = turn(Math.atan2(dx, dz) - s.yaw);
        s.yaw += swing * Math.min(1, dt * 4);
        s.pitch += (-Math.atan2(dy, flat) * 0.7 - s.pitch) * Math.min(1, dt * 3);
        s.root.rotation.set(s.pitch, s.yaw, -swing * 0.35);
      }
      // Whoever is looked at is pleased about it
      const glad = this.view === "fish" && s.fish.id === this.chosen ? 1 : 0;
      this.gladden(s, glad, dt);
    }
  }

  private gladden(s: Swimmer, want: number, dt: number): void {
    if (s.happy === want) return;
    s.happy += clamp(want - s.happy, -dt * 2, dt * 2);
    s.mat.uniforms.uHappy!.value = s.happy;
  }

  // ------------------------------------------------------------ moving in

  startShow(ids: readonly number[]): void {
    this.showFish.length = 0;
    this.showFish.push(...this.swimmers.filter((s) => ids.includes(s.fish.id)).sort((a, b) => b.sp.price - a.sp.price));
    if (this.showFish.length === 0) return;
    this.show = 0;
    this.splashed = false;
    this.jump = true;
    this.chosen = this.showFish[0]!.fish.id;
    this.bucket.visible = this.rope.visible = true;
    (this.bucket.getObjectByName("water") as THREE.Mesh).visible = true;
  }

  /** Name of the fish the show is about. */
  get star(): Species | null {
    return this.showFish[0]?.sp ?? null;
  }

  get starPosing(): boolean {
    return this.show >= T.pose - 0.4;
  }

  endShow(): void {
    if (this.show < 0) return;
    this.show = -1;
    this.bucket.visible = this.rope.visible = false;
    for (const s of this.showFish) this.release(s, s === this.showFish[0] ? POSE : s.root.position.y < -0.5 && s.root.visible ? s.root.position : SPLASH);
    this.orbit.fish = { yaw: 0.28, pitch: 0.06, dist: 1 };
    this.view = "fish";
  }

  private release(s: Swimmer, at: THREE.Vector3): void {
    if (!s.arriving) return;
    s.arriving = false;
    s.root.visible = true;
    s.root.scale.setScalar(1);
    s.from.copy(at);
    s.from.y = Math.min(-0.6, s.from.y);
    s.free = 0;
    // Its round begins right here
    const t = this.clock0 + this.time + 2;
    const room = 0.35 + s.len * 0.45;
    s.a = Math.asin(clamp(s.from.x / (TANK_X - 0.6 - room), -0.95, 0.95)) - s.w * t;
    s.b = Math.asin(clamp(s.from.z / (TANK_Z - 0.5 - room) / 0.72, -0.9, 0.9)) - s.w * 1.7 * t;
  }

  private stepShow(dt: number): void {
    const before = this.show;
    this.show += dt;
    const t = this.show;
    const tilt = smooth(T.tip, T.drop + 0.35, t) * 2.05 * (1 - smooth(T.water + 0.3, T.water + 1.2, t));
    const swing = Math.sin(t * 3.1) * 0.12 * Math.exp(-t * 0.9);
    const slide = 1 - smooth(-0.3, 1.5, t);
    this.bucket.position.set(BUCKET.x + slide * 5, BUCKET.y + 0.2, BUCKET.z);
    this.bucket.rotation.z = tilt + swing;
    this.rope.position.set(this.bucket.position.x - Math.sin(tilt + swing) * 1.18, this.bucket.position.y + Math.cos(tilt + swing) * 1.18, BUCKET.z);
    this.rope.scale.y = Math.max(0.1, CEILING - this.rope.position.y);
    if (before < T.drop + 0.1 && t >= T.drop + 0.1) (this.bucket.getObjectByName("water") as THREE.Mesh).visible = false;
    if (t > T.drop - 0.05 && t < T.drop + 0.75) for (let k = 0; k < 3; k += 1) this.drops.emit(this.bucket.position.x - 1.0 + Math.random() * 0.3, this.bucket.position.y - 0.2, BUCKET.z + (Math.random() - 0.5) * 0.8, -1.2 + Math.random() * 0.8, 0.6 - Math.random() * 1.2, (Math.random() - 0.5) * 0.8, 1.2);
    this.showFish.forEach((s, k) => {
      const late = Math.min(k, 7) * 0.13;
      if (k > 0 && t - late > T.water + 0.7) {
        this.release(s, s.root.position);
        return;
      }
      if (s.arriving) this.poseShow(s, t - late, k, dt);
    });
    const star = this.showFish[0]!;
    if (!this.splashed && t >= T.water) {
      this.splashed = true;
      this.onSplash?.();
      for (let k = 0; k < 46; k += 1) {
        const a = Math.random() * 6.28;
        const r = 0.6 + Math.random() * 2.2;
        this.drops.emit(SPLASH.x + Math.cos(a) * 0.3, 0.05, SPLASH.z + Math.sin(a) * 0.3, Math.cos(a) * r, 2 + Math.random() * 3.4, Math.sin(a) * r, 1.3);
      }
      this.burst(SPLASH.x, -0.4, SPLASH.z, 26, 1.1);
    }
    const glad = t > T.pose - 0.5 ? 1 : 0;
    if (before < T.pose && t >= T.pose) {
      this.onHappy?.();
      this.burst(POSE.x, POSE.y - 0.3, POSE.z, 12, 0.8);
    }
    this.gladden(star, glad, dt);
    if (t >= T.end) this.endShow();
  }

  onSplash?: () => void;
  onHappy?: () => void;

  /** The star of the show: peeps out of the bucket, jumps, dives, loops and poses for the camera. */
  private poseShow(s: Swimmer, t: number, k: number, dt: number): void {
    const root = s.root;
    root.visible = true;
    const p = root.position;
    // Big ones make themselves small in the bucket
    const fits = Math.min(1, (k === 0 ? 1.15 : 0.75) / s.len);
    root.scale.setScalar(fits + (1 - fits) * smooth(T.drop, T.drop + 0.4, t));
    const len = s.len * root.scale.x;
    if (t < T.drop) {
      // Head above the rim, tail in the water
      const peep = k === 0 ? smooth(0.5, 1.1, t) : 0;
      const side = k === 0 ? 0 : (((k * 37) % 10) / 10 - 0.5) * 0.9;
      const local = this.v.set(side, -0.28 - len * 0.5 + peep * (0.12 + len * 0.5) + Math.sin(t * 7 + k) * 0.03, k === 0 ? 0 : -0.3 + (k % 3) * 0.2);
      p.copy(local.applyEuler(this.bucket.rotation)).add(this.bucket.position);
      root.rotation.set(-Math.PI / 2 + 0.25, Math.PI / 2 + Math.sin(t * 4) * 0.25, this.bucket.rotation.z * 0.8);
      root.visible = k === 0;
      return;
    }
    if (t < T.water) {
      const u = (t - T.drop) / (T.water - T.drop);
      const spread = k === 0 ? 0 : (((k * 53) % 10) / 10 - 0.5) * 2.4;
      const sx = BUCKET.x - 0.9;
      p.set(sx + (SPLASH.x + spread * 0.5 - sx) * u, BUCKET.y + 0.1 + 2.6 * u - (BUCKET.y + 2.9) * u * u + (len * 0.2) * (1 - u), SPLASH.z + spread * u);
      const slope = Math.atan2(2.6 - 2 * (BUCKET.y + 2.9) * u, -(sx - SPLASH.x) * 2);
      root.rotation.set(-(Math.PI / 2 - Math.abs(slope + Math.PI / 2)) * 0 + (u - 0.35) * 2.0, -Math.PI / 2, Math.sin(t * 22) * 0.25);
      return;
    }
    if (k > 0) {
      const u = t - T.water;
      p.y = Math.max(-2.2, p.y - dt * (3.2 - u * 2.6));
      return;
    }
    const at = (time: number, out: THREE.Vector3): THREE.Vector3 => {
      if (time < T.down) {
        const u = (time - T.water) / (T.down - T.water);
        const e = 1 - (1 - u) * (1 - u);
        return out.set(SPLASH.x - 0.7 * Math.sin(e * Math.PI * 0.9), -2.9 * e, SPLASH.z - 0.25 * e);
      }
      if (time < T.loop) {
        // One loop of joy
        const u = smooth(0, 1, (time - T.down) / (T.loop - T.down));
        const a = u * Math.PI * 2;
        const r = 0.75 + len * 0.25;
        return out.set(SPLASH.x - 0.22 + u * 1.2 + Math.sin(a) * r, -2.9 + (1 - Math.cos(a)) * r, SPLASH.z - 0.25);
      }
      const u = smooth(0, 1, (time - T.loop) / (T.pose - T.loop));
      return out.set(SPLASH.x + 0.98, -2.9, SPLASH.z - 0.25).lerp(POSE, u);
    };
    at(t, p);
    const ahead = at(t + 0.05, this.v2).sub(p);
    const posing = smooth(T.pose - 0.7, T.pose + 0.1, t);
    if (ahead.lengthSq() > 1e-6) {
      const flat = Math.hypot(ahead.x, ahead.z);
      if (t >= T.down && t < T.loop) {
        const back = ahead.x < 0;
        s.yaw = Math.PI / 2;
        s.pitch = back ? -Math.PI + Math.atan2(ahead.y, flat) : -Math.atan2(ahead.y, flat);
      } else {
        s.yaw += turn(Math.atan2(ahead.x, ahead.z) - s.yaw) * Math.min(1, dt * 6);
        s.pitch += (turn(-Math.atan2(ahead.y, flat) - s.pitch)) * Math.min(1, dt * 7);
      }
    }
    const dance = posing * Math.sin(t * 7.5);
    root.rotation.set(s.pitch * (1 - posing) + dance * 0.1 - posing * 0.08, s.yaw + turn(0.95 - s.yaw) * posing + dance * 0.12, dance * 0.22);
    p.y += posing * Math.abs(Math.sin(t * 3.75)) * 0.12;
    if (posing > 0.9) s.yaw = 0.95;
  }

  private burst(x: number, y: number, z: number, count: number, wide: number): void {
    for (const b of this.bubbleAt) {
      if (count <= 0) return;
      if (!b.held || b.s > 0) continue;
      b.x = x + (Math.random() - 0.5) * wide;
      b.y = y - Math.random() * wide;
      b.z = z + (Math.random() - 0.5) * wide;
      b.v = 0.8 + Math.random();
      b.s = 0.05 + Math.random() * 0.09;
      count -= 1;
    }
  }

  private startBubble(b: { x: number; z: number }): void {
    const [x, z] = [[-7.2, 1.9], [-11.6, 3], [-3.2, 4.2], [11.4, 1.2], [4.2, -2.2]][Math.floor(Math.random() * 5)]!;
    b.x = x! + (Math.random() - 0.5) * 0.35;
    b.z = z! + (Math.random() - 0.5) * 0.35;
  }

  private stepBubbles(dt: number): void {
    const pos = this.bubbles.geometry.getAttribute("position") as THREE.BufferAttribute;
    const size = this.bubbles.geometry.getAttribute("aSize") as THREE.BufferAttribute;
    this.bubbleAt.forEach((b, i) => {
      if (b.held && b.s === 0) {
        size.setX(i, 0);
        return;
      }
      b.y += b.v * dt;
      if (b.y > -0.08) {
        if (b.held) b.s = 0;
        else {
          b.y = SAND + 0.3;
          this.startBubble(b);
        }
      }
      pos.setXYZ(i, b.x + Math.sin(this.time * 3 + i) * 0.05, b.y, b.z + Math.cos(this.time * 2.6 + i) * 0.05);
      size.setX(i, b.s);
    });
    pos.needsUpdate = true;
    size.needsUpdate = true;
    // Hearts over a happy fish
    const glad = this.swimmers.find((s) => s.fish.id === this.chosen && s.happy > 0.9);
    this.heartIn -= dt;
    if (glad && this.heartIn <= 0) {
      const free = this.hearts.find((h) => h.life <= 0);
      this.heartIn = this.show >= 0 ? 0.3 : 1.6;
      if (free) {
        free.life = 1.7;
        free.vx = (Math.random() - 0.5) * 0.5;
        free.sprite.position.copy(glad.root.position).add(this.v.set((Math.random() - 0.5) * glad.len * 0.7, glad.len * 0.35, 0.1));
        free.sprite.visible = true;
      }
    }
    for (const h of this.hearts) {
      if (h.life <= 0) continue;
      h.life -= dt;
      h.sprite.position.y += dt * 0.55;
      h.sprite.position.x += h.vx * dt;
      const k = Math.min(1, (1.7 - h.life) * 4) * Math.min(1, h.life * 2);
      h.sprite.scale.setScalar(Math.max(0.001, 0.26 * k));
      h.sprite.visible = h.life > 0;
    }
  }

  // ------------------------------------------------------------ camera

  setView(view: SeaView): void {
    this.view = view;
    if (view === "fish" && !this.swimmers.some((s) => s.fish.id === this.chosen)) this.chosen = this.swimmers[0]?.fish.id ?? -1;
  }

  /** Eyes of the walker or diver. */
  pose(x: number, y: number, z: number, yaw: number, pitch: number): void {
    this.wantEye.set(x, y, z);
    this.wantLook.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).add(this.wantEye);
  }

  turnBy(dx: number, dy: number): void {
    const o = this.view === "fish" ? this.orbit.fish : this.orbit.over;
    o.yaw -= dx * 0.006;
    o.pitch = clamp(o.pitch + dy * 0.005, -0.55, 1.15);
  }

  zoomBy(factor: number): void {
    if (this.view === "fish") this.orbit.fish.dist = clamp(this.orbit.fish.dist * factor, 0.55, 3.2);
    else this.orbit.over.dist = clamp(this.orbit.over.dist * factor, 6, 24);
  }

  /** The fish under a tap, −1 for none. */
  pick(clientX: number, clientY: number, rect: DOMRect): number {
    let best = -1;
    let bestD = 48;
    for (const s of this.swimmers) {
      const p = this.v.copy(s.root.position).project(this.camera);
      if (p.z > 1) continue;
      const d = Math.hypot(((p.x + 1) / 2) * rect.width + rect.left - clientX, ((1 - p.y) / 2) * rect.height + rect.top - clientY);
      if (d < bestD) {
        bestD = d;
        best = s.fish.id;
      }
    }
    return best;
  }

  private aim(): number {
    if (this.show >= 0) {
      const t = this.show;
      const star = this.showFish[0]!;
      const p = star.root.position;
      const near = Math.max(1.8, star.len * 1.2 + 0.8) * (this.camera.aspect < 0.8 ? 1.35 : 1);
      if (t < T.water - 0.1) {
        this.wantEye.set(BUCKET.x - 0.7 - t * 0.12, BUCKET.y + 1.15 - t * 0.1, BUCKET.z + 5.0 - t * 0.35);
        this.wantLook.set(this.bucket.position.x * 0.5 + BUCKET.x * 0.5 - 0.3, BUCKET.y + 0.1, BUCKET.z);
        if (t > T.drop) this.wantLook.lerp(p, 0.8);
        return 7;
      }
      if (t < T.loop) {
        this.wantEye.set(SPLASH.x + 0.8, Math.min(-1.1, p.y + 0.5), Math.min(TANK_Z - 0.4, SPLASH.z + near + 0.7));
        this.wantLook.copy(p);
        return t < T.water + 0.5 ? 7.5 : 4.5;
      }
      const drift = (t - T.pose) * 0.05;
      this.wantEye.set(POSE.x + 0.55 + drift, POSE.y + 0.22, POSE.z + near);
      this.wantLook.set(p.x, p.y * 0.3 + POSE.y * 0.7 + 0.05, p.z);
      return 3.4;
    }
    if (this.view === "over") {
      const o = this.orbit.over;
      const cp = Math.cos(o.pitch);
      this.wantLook.set(0, -3.4, 0);
      this.wantEye.set(Math.sin(o.yaw) * cp * o.dist, -3.4 + Math.sin(o.pitch) * o.dist, Math.cos(o.yaw) * cp * o.dist);
      this.wantEye.set(clamp(this.wantEye.x, -HALL_X + 1, HALL_X - 1), clamp(this.wantEye.y, FLOOR + 0.6, CEILING - 1.2), clamp(this.wantEye.z, BACK + 1, FRONT - 1));
      return 5;
    }
    if (this.view === "fish") {
      const s = this.swimmers.find((entry) => entry.fish.id === this.chosen);
      if (s) {
        const o = this.orbit.fish;
        const dist = (Math.max(1.7, s.len * 1.5 + 0.8) * o.dist) * (this.camera.aspect < 0.8 ? 1.3 : 1);
        const p = s.root.position;
        const cp = Math.cos(o.pitch);
        this.wantLook.copy(p);
        this.wantEye.set(p.x + Math.sin(o.yaw) * cp * dist, clamp(p.y + Math.sin(o.pitch) * dist + 0.1, SAND + 0.4, CEILING - 1), p.z + Math.cos(o.yaw) * cp * dist);
        return 5;
      }
    }
    return 0;
  }

  update(dt: number, width: number, height: number): void {
    this.time += dt;
    const aspect = width / Math.max(1, height);
    if (Math.abs(this.camera.aspect - aspect) > 0.001) {
      this.camera.aspect = aspect;
      this.camera.fov = aspect < 0.8 ? 68 : 58;
      this.camera.updateProjectionMatrix();
    }
    if (this.show >= 0) this.stepShow(dt);
    this.stepFish(dt);
    this.stepVisitors(dt);
    this.stepBubbles(dt);
    this.drops.update(dt);
    const speed = this.aim();
    // Your own steps are followed at once, everything else glides
    const near = speed === 0 && this.eye.distanceToSquared(this.wantEye) < 1.4;
    const k = this.jump || near ? 1 : 1 - Math.exp(-dt * (speed || 9));
    this.jump = false;
    this.eye.lerp(this.wantEye, k);
    this.look.lerp(this.wantLook, k);
    this.camera.position.copy(this.eye);
    if (speed === 0 && k === 1) {
      const d = this.v.subVectors(this.wantLook, this.wantEye).normalize();
      this.camera.quaternion.setFromEuler(this.lookEuler.set(Math.asin(clamp(d.y, -1, 1)), Math.atan2(-d.x, -d.z), 0, "YXZ"));
    } else this.camera.lookAt(this.look);
    this.shared.uTime.value = this.time;
    this.shared.uCamPos.value.copy(this.camera.position);
    const wet = this.camera.position.y < 0 && Math.abs(this.camera.position.x) < TANK_X && Math.abs(this.camera.position.z) < TANK_Z && (Math.abs(this.camera.position.x) > TUNNEL || this.camera.position.y > ARCH_FROM + TUNNEL);
    this.shared.uDensity.value += ((wet ? 0.7 : 0.34) - this.shared.uDensity.value) * Math.min(1, dt * 4);
    (this.bubbles.material as THREE.ShaderMaterial).uniforms.uScale!.value = height * this.renderer.getPixelRatio() * 0.9;
  }

  /** The next picture may be anywhere: no gliding there. */
  cut(): void {
    this.jump = true;
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.scene.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material & { map?: THREE.Texture } | undefined;
      if (mat && !Array.isArray(mat) && mat.map && (o as THREE.Mesh).isMesh) mat.map.dispose();
    });
    disposeObject3D(this.scene);
  }
}

/** Only what all merged parts have: place, normal, colour, no index. */
function bare(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(flat.attributes)) if (name !== "position" && name !== "normal" && name !== "color") flat.deleteAttribute(name);
  return flat;
}

function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  draw(el.getContext("2d")!);
  const tex = new THREE.CanvasTexture(el);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const signTexture = (text: string): THREE.CanvasTexture => canvas(1024, 128, (c) => {
  c.font = '92px "CL Sign", "Arial Black", sans-serif';
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#f5b83a";
  c.fillText(text, 512, 70, 1000);
});

const heartTexture = (): THREE.CanvasTexture => canvas(64, 64, (c) => {
  c.fillStyle = "#ff6f6a";
  c.strokeStyle = "#fff4e6";
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(32, 55);
  c.bezierCurveTo(2, 34, 8, 8, 24, 10);
  c.bezierCurveTo(30, 11, 32, 17, 32, 20);
  c.bezierCurveTo(32, 17, 34, 11, 40, 10);
  c.bezierCurveTo(56, 8, 62, 34, 32, 55);
  c.stroke();
  c.fill();
});

/** Soft slanted glare on the panes. */
const glareTexture = (): THREE.CanvasTexture => canvas(256, 256, (c) => {
  c.fillStyle = "#000";
  c.fillRect(0, 0, 256, 256);
  c.fillStyle = "rgba(190, 235, 245, 0.16)";
  for (const [x, w] of [[40, 34], [88, 10], [176, 22]] as const) {
    c.beginPath();
    c.moveTo(x + 60, 0);
    c.lineTo(x + 60 + w, 0);
    c.lineTo(x - 40 + w, 256);
    c.lineTo(x - 40, 256);
    c.fill();
  }
});
