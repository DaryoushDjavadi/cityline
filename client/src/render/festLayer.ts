/** Feasts to look at: stage, stalls, strings of lights, people who dance, fireworks and camp fires. Rules in shared/src/fests.ts. */
import * as THREE from "three";
import { festFireworks, skateSite, ServiceKind, type CityState, type Fest, type FestKind } from "../../../shared/src/index.ts";
import { Soup } from "./boxSoup.ts";
import { CIVILIANS, crowdGeometry, palette } from "./characterModels.ts";
import { softDotTexture } from "./softDot.ts";
import { WeddingScene } from "./weddingScene.ts";

let pool: THREE.CanvasTexture | null = null;
/** Light on the ground that has no edge. */
function glowTexture(): THREE.CanvasTexture {
  if (pool) return pool;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const g = canvas.getContext("2d")!;
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 8; i += 1) fade.addColorStop(i / 8, `rgba(255,255,255,${(0.5 + 0.5 * Math.cos((Math.PI * i) / 8)).toFixed(3)})`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return (pool = new THREE.CanvasTexture(canvas));
}

const PLUM = 0x5b4c58;
const WOOD = 0x8a5a3c;
const DARK_WOOD = 0x6b432e;
const CREAM = 0xf6ebd9;
const GAY = [0xd9482c, 0xf5b83a, 0x2f9c9c, 0xe8652d] as const;
/** People are drawn up to here. */
const NEAR = 420;
const LOOKS = 6;
const FRAMES = ["cheer0", "cheer1", "cheer2", "cheer3", "cheer4", "idle0", "idle1"] as const;
const SHELLS = 5;
const SPARKS = 70;

let bodies: THREE.BufferGeometry[][] | null = null;
/** Six people in the poses of clapping and standing, shared by all feasts. */
const people = (): THREE.BufferGeometry[][] => (bodies ??= Array.from({ length: LOOKS }, (_, i) => FRAMES.map((frame) => crowdGeometry({ body: CIVILIANS[(i * 5) % CIVILIANS.length]!, palette: palette(i * 17 + 41) }, frame))));

interface Guest { x: number; y: number; z: number; yaw: number; size: number }
interface Scene {
  fest: Fest;
  y: number;
  group: THREE.Group;
  crowd: THREE.InstancedMesh[];
  guests: Guest[][];
  lively: boolean;
  bulbs: THREE.MeshBasicMaterial;
  pool: THREE.MeshBasicMaterial;
  flames: THREE.Mesh[];
  beat: number;
  wedding: WeddingScene | null;
}

const between = (seed: number): number => {
  const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export class FestLayer {
  readonly group = new THREE.Group();
  groundAt: (x: number, z: number) => number = () => 0;
  waterAt: (x: number, z: number) => boolean = () => false;
  /** Set by the game: the bang, with the distance to the camera. */
  bang: (distance: number) => void = () => undefined;
  private readonly scenes = new Map<number, Scene>();
  private seen: unknown = null;
  private city: CityState | null = null;
  private readonly solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  private readonly skin = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
  private readonly flame = new THREE.MeshBasicMaterial({ color: 0xffa23a, transparent: true, opacity: 0.92, toneMapped: false });
  private readonly heart = new THREE.MeshBasicMaterial({ color: 0xffe49a, toneMapped: false });
  private readonly dummy = new THREE.Object3D();
  private time = 0;
  private readonly sky: { points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>; way: Float32Array; age: number; life: number; from: THREE.Vector3; tall: number; burst: boolean }[] = [];
  private nextShell = 0;
  private readonly ray = new THREE.Raycaster();
  private readonly at = new THREE.Vector2();

  constructor() { this.group.name = "fests"; }

  show(city: CityState): void {
    const fests = city.progress?.fests;
    if (fests === this.seen && city === this.city) return;
    this.seen = fests;
    const gone = new Set(this.scenes.keys());
    for (const fest of fests ?? []) {
      const old = this.scenes.get(fest.id);
      if (old && city.gen?.seed === this.city?.gen?.seed && old.fest.kind === fest.kind && old.fest.x === fest.x && old.fest.z === fest.z) {
        old.fest = fest;
        gone.delete(fest.id);
        continue;
      }
      if (old) this.drop(fest.id);
      this.scenes.set(fest.id, this.build(city, fest));
      gone.delete(fest.id);
    }
    for (const id of gone) this.drop(id);
    this.city = city;
  }

  /** The feast under the pointer, and how far away. */
  pick(camera: THREE.Camera, x: number, y: number): { fest: Fest; distance: number } | null {
    if (this.scenes.size === 0) return null;
    this.ray.setFromCamera(this.at.set(x, y), camera);
    let best: { fest: Fest; distance: number } | null = null;
    for (const { group, fest } of this.scenes.values()) for (const hit of this.ray.intersectObject(group, true)) {
      if (!hit.object.visible || (hit.object as THREE.Mesh).material === undefined || ((hit.object as THREE.Mesh).material as THREE.Material).blending === THREE.AdditiveBlending) continue;
      if (!best || hit.distance < best.distance) best = { fest, distance: hit.distance };
      break;
    }
    return best;
  }

  private drop(id: number): void {
    const scene = this.scenes.get(id);
    if (!scene) return;
    this.scenes.delete(id);
    scene.wedding?.dispose();
    this.group.remove(scene.group);
    scene.group.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      if (part instanceof THREE.InstancedMesh) part.dispose();
      else part.geometry.dispose();
    });
    scene.bulbs.dispose();
    scene.pool.dispose();
  }

  private build(city: CityState, fest: Fest): Scene {
    const y = this.groundAt(fest.x, fest.z);
    const group = new THREE.Group();
    group.position.set(fest.x, y, fest.z);
    const { kind } = fest;
    const soup = new Soup();
    const glow = new Soup();
    // Sea feasts look at the sea, those on a square to the south where the camera usually is
    let yaw = 0;
    if (kind === "party" || kind === "surf" || kind === "wedding") {
      let best = Infinity;
      for (let k = 0; k < 16; k += 1) {
        const a = (k / 16) * Math.PI * 2;
        for (let d = 6; d < 90 && d < best; d += 4) if (this.waterAt(fest.x + Math.sin(a) * d, fest.z + Math.cos(a) * d)) [best, yaw] = [d, kind === "wedding" ? a + Math.PI : a];
      }
    }
    group.rotation.y = yaw;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const ground = (x: number, z: number): number => this.groundAt(fest.x + x * cos + z * sin, fest.z - x * sin + z * cos) - y;
    const site = kind === "skate" ? this.parkAt(city, fest) : null;
    const spots = site ? parkSide(soup, glow, site, ground) : LAYOUTS[kind as Exclude<FestKind, "skate">](soup, glow, ground);
    const mesh = new THREE.Mesh(soup.geometry(), this.solid);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    const bulbs = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    if (!glow.empty) group.add(new THREE.Mesh(glow.geometry(), bulbs));
    const wide = kind === "fire" ? 9 : 26;
    const pool = new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xffa95a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3 });
    if (kind !== "skate") {
      // Follows the ground, so that no slope cuts it off
      const plane = new THREE.PlaneGeometry(wide, wide, 10, 10).rotateX(-Math.PI / 2);
      const at = plane.getAttribute("position");
      for (let i = 0; i < at.count; i += 1) at.setY(i, ground(at.getX(i), at.getZ(i)) + 0.07);
      const light = new THREE.Mesh(plane, pool);
      light.renderOrder = 2;
      group.add(light);
    }
    const flames: THREE.Mesh[] = [];
    if (kind === "fire" || kind === "party") {
      const big = kind === "fire" ? 1 : 1.25;
      const base = kind === "fire" ? [0, 0] : [0, 4.5];
      for (const [size, tall, material] of [[0.42, 1.25, this.flame], [0.3, 0.95, this.flame], [0.2, 0.7, this.heart]] as const) {
        const tongue = new THREE.Mesh(new THREE.ConeGeometry(size * big, tall * big, 7).translate(0, (tall * big) / 2, 0), material);
        tongue.position.set(base[0]!, ground(base[0]!, base[1]!) + 0.16, base[1]!);
        flames.push(tongue);
        group.add(tongue);
      }
    }
    const guests: Guest[][] = Array.from({ length: LOOKS }, () => []);
    spots.forEach(([x, z, face], i) => guests[i % LOOKS]!.push({ x, y: ground(x, z), z, yaw: face, size: 0.94 + between(i + fest.id * 7) * 0.12 }));
    const crowd = guests.map((list, look) => {
      const instanced = new THREE.InstancedMesh(people()[look]![0]!, this.skin, Math.max(1, list.length));
      instanced.count = list.length;
      instanced.castShadow = true;
      instanced.frustumCulled = false;
      group.add(instanced);
      return instanced;
    });
    this.group.add(group);
    const pair = kind === "wedding" ? city.progress?.couples?.find((one) => one.fest === fest.id) : undefined;
    // Whoever comes later finds them where they are by now
    const wedding = pair ? new WeddingScene(pair, ground, Math.max(0, (city.tick - fest.from) / 2)) : null;
    if (wedding) group.add(wedding.group);
    return { fest, y, group, crowd, guests, lively: kind !== "market" && !wedding, bulbs, pool, flames, beat: -1, wedding };
  }

  private parkAt(city: CityState, fest: Fest) {
    const cell = city.services.findIndex((service, index) => {
      if (service !== ServiceKind.Skatepark) return false;
      const site = skateSite(city, index);
      return Math.hypot(site.x - fest.x, site.z - fest.z) < 2;
    });
    return cell < 0 ? null : skateSite(city, cell);
  }

  /** The camera of a ceremony in the world, null = none is on. */
  ceremony(id: number): { age: number; eye: THREE.Vector3; to: THREE.Vector3; fov: number } | null {
    const scene = this.scenes.get(id);
    if (!scene?.wedding?.running) return null;
    const { eye, to, fov } = scene.wedding.view();
    scene.group.updateMatrixWorld();
    return { age: scene.wedding.age, eye: scene.group.localToWorld(new THREE.Vector3(...eye)), to: scene.group.localToWorld(new THREE.Vector3(...to)), fov };
  }

  /** night 0..1 */
  update(dt: number, night: number, tick: number, camera: THREE.Vector3): void {
    if (this.scenes.size === 0 && this.sky.every((shell) => shell.age < 0)) return;
    this.time += dt;
    const { time } = this;
    for (const scene of this.scenes.values()) {
      const far = Math.hypot(scene.fest.x - camera.x, scene.y - camera.y, scene.fest.z - camera.z);
      const flicker = 0.9 + 0.1 * Math.sin(time * 11) * Math.sin(time * 7.3);
      scene.bulbs.color.setScalar(0.72 + night * 0.95);
      scene.pool.opacity = night * (scene.fest.kind === "fire" ? 0.55 : 0.3) * (scene.flames.length > 0 ? flicker : 1);
      scene.flames.forEach((tongue, i) => {
        const w = time * (6 + i * 2.3) + i * 2;
        tongue.scale.set(1 + 0.16 * Math.sin(w), 1 + 0.2 * Math.sin(w * 1.31 + 1), 1 + 0.16 * Math.cos(w * 0.9));
        tongue.rotation.set(0.1 * Math.sin(w * 0.7), w * 0.3, 0.12 * Math.cos(w * 0.8));
      });
      const seen = far < NEAR;
      for (const mesh of scene.crowd) mesh.visible = seen;
      const { wedding } = scene;
      if (wedding) {
        wedding.update(dt);
        scene.lively = wedding.cheering;
      }
      if (seen) this.dance(scene, time);
      if ((wedding ? wedding.age > 21 && wedding.age < 60 : festFireworks(scene.fest, tick)) && (this.nextShell -= dt) < 0) {
        this.nextShell = 0.5 + Math.random() * 1.5;
        this.launch(scene.fest.x + (Math.random() - 0.5) * 16, scene.y + 1.5, scene.fest.z - 7);
      }
    }
    this.burn(dt, camera);
  }

  private dance(scene: Scene, time: number): void {
    // Six steps a second are enough for clapping hands
    const beat = Math.floor(time * (scene.lively ? 9 : 2));
    if (beat === scene.beat) return;
    scene.beat = beat;
    const { dummy } = this;
    scene.crowd.forEach((mesh, look) => {
      const frames = people()[look]!;
      const claps = scene.lively && look % 3 !== 2;
      mesh.geometry = claps ? frames[(beat + look) % 5]! : frames[5 + (Math.floor(beat / (scene.lively ? 9 : 2)) + look) % 2]!;
      scene.guests[look]!.forEach((guest, i) => {
        const phase = beat * 0.72 + i * 1.7 + look;
        const hop = scene.lively ? Math.max(0, Math.sin(phase)) * 0.16 : 0;
        dummy.position.set(guest.x, guest.y + hop, guest.z);
        dummy.rotation.set(0, guest.yaw + (scene.lively ? Math.sin(phase * 0.5) * 0.3 : 0), 0);
        dummy.scale.setScalar(guest.size);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  private launch(x: number, y: number, z: number): void {
    let shell = this.sky.find((entry) => entry.age < 0);
    if (!shell) {
      if (this.sky.length >= SHELLS) return;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
      const points = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 2.2, map: softDotTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      points.frustumCulled = false;
      this.group.add(points);
      shell = { points, way: new Float32Array(SPARKS * 3), age: -1, life: 0, from: new THREE.Vector3(), tall: 0, burst: false };
      this.sky.push(shell);
    }
    shell.from.set(x, y, z);
    shell.tall = 42 + Math.random() * 26;
    shell.age = 0;
    shell.life = 3.4;
    shell.burst = false;
    shell.points.visible = true;
    shell.points.material.color.setHex([0xff6a45, 0xffcf4d, 0x5fe0d6, 0xff9a3d, 0xfff0d0][Math.floor(Math.random() * 5)]!);
    const ring = Math.random() < 0.25;
    for (let i = 0; i < SPARKS; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const up = ring ? 0 : Math.random() * 2 - 1;
      const flat = Math.sqrt(1 - up * up);
      const pace = ring ? 17 : 13 + Math.random() * 7;
      shell.way.set([Math.cos(a) * flat * pace, up * pace + (ring ? Math.sin(a) * 5 : 0), Math.sin(a) * flat * pace], i * 3);
    }
  }

  private burn(dt: number, camera: THREE.Vector3): void {
    for (const shell of this.sky) {
      if (shell.age < 0) continue;
      shell.age += dt;
      const { points, way, from } = shell;
      if (shell.age > shell.life) {
        shell.age = -1;
        points.visible = false;
        continue;
      }
      const at = points.geometry.getAttribute("position") as THREE.BufferAttribute;
      const list = at.array as Float32Array;
      const rise = Math.min(1, shell.age / 1.1);
      const top = from.y + shell.tall * (1 - (1 - rise) ** 2);
      if (rise < 1) {
        // The trail of the rocket
        for (let i = 0; i < SPARKS; i += 1) list.set([from.x + way[i * 3]! * 0.012, i < 14 ? top - i * 0.55 : top, from.z + way[i * 3 + 2]! * 0.012], i * 3);
        points.material.size = 0.8;
        points.material.opacity = 0.9;
      } else {
        if (!shell.burst) {
          shell.burst = true;
          this.bang(Math.hypot(from.x - camera.x, top - camera.y, from.z - camera.z));
        }
        const t = shell.age - 1.1;
        const spread = (1 - Math.exp(-t * 1.6)) / 1.6;
        for (let i = 0; i < SPARKS; i += 1) list.set([from.x + way[i * 3]! * spread * 1.5, top + way[i * 3 + 1]! * spread * 1.5 - 2.6 * t * t, from.z + way[i * 3 + 2]! * spread * 1.5], i * 3);
        points.material.size = 2.4;
        points.material.opacity = Math.max(0, 1 - (t / 2.3) ** 2);
      }
      at.needsUpdate = true;
    }
  }
}

/* ------------------------------------------------------------ what stands there */

type Ground = (x: number, z: number) => number;
/** x, z, facing of everybody who came. */
type Spot = [number, number, number];

const toward = (x: number, z: number, tx: number, tz: number): number => Math.atan2(tx - x, tz - z);

/** Lamps on a wire that hangs through a little. */
function garland(soup: Soup, glow: Soup, a: readonly [number, number, number], b: readonly [number, number, number], colors: readonly number[]): void {
  const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const n = Math.max(3, Math.round(long / 1.1));
  const yaw = Math.atan2(b[0] - a[0], b[2] - a[2]);
  const at = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * long * 0.07, a[2] + (b[2] - a[2]) * t];
  for (let i = 0; i < n; i += 1) {
    const [x, y, z] = at((i + 0.5) / n);
    soup.box(x, y, z, 0.03, 0.03, long / n, yaw, PLUM);
    glow.box(x, y - 0.13, z, 0.17, 0.2, 0.17, yaw + 0.8, colors[i % colors.length]!);
  }
}

const pole = (soup: Soup, x: number, z: number, y: number, tall: number, color = PLUM): void => soup.box(x, y + tall / 2 - 0.3, z, 0.13, tall + 0.6, 0.13, 0, color);

function stall(soup: Soup, glow: Soup, x: number, z: number, y: number, yaw: number, color: number, wood: boolean, snow: boolean): void {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const box = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, c: number): void => soup.box(x + lx * cos + lz * sin, y + ly, z - lx * sin + lz * cos, sx, sy, sz, yaw, c);
  const body = wood ? WOOD : CREAM;
  box(0, 0.4, 0.7, 2.9, 1.1, 0.16, body);
  box(0, 0.98, 0.78, 3.1, 0.08, 0.5, wood ? DARK_WOOD : color);
  box(0, 1.1, -0.8, 2.9, 2.6, 0.12, wood ? DARK_WOOD : body);
  for (const s of [-1, 1]) {
    box(s * 1.42, 1.1, 0, 0.1, 2.6, 1.6, body);
    box(s * 1.42, 1.25, 0.78, 0.12, 2.5, 0.12, wood ? DARK_WOOD : PLUM);
  }
  // Something to sell
  for (let i = 0; i < 5; i += 1) box(-1.1 + i * 0.55, 1.12, 0.74, 0.3, 0.2, 0.26, [0xe8652d, 0xb5522f, 0xf5b83a, 0x9c3a2a, 0xe9d3a6][i]!);
  if (wood) {
    for (const s of [-1, 1]) for (let i = 0; i < 4; i += 1) box(0, 2.45 + i * 0.2, s * (1.15 - i * 0.29), 3.5, 0.2, 0.36, snow ? 0xf4f1ea : DARK_WOOD);
    box(0, 3.2, 0, 3.4, 0.16, 0.3, snow ? 0xf4f1ea : DARK_WOOD);
  } else {
    for (let i = 0; i < 8; i += 1) box(-1.4 + i * 0.4, 2.52, 0.2, 0.4, 0.1, 2.5, i % 2 ? CREAM : color);
    for (let i = 0; i < 8; i += 1) box(-1.4 + i * 0.4, 2.36, 1.44, 0.4, 0.3, 0.06, i % 2 ? CREAM : color);
  }
  const lx = x + 0.9 * sin;
  const lz = z + 0.9 * cos;
  garland(soup, glow, [lx - 1.5 * cos, y + 2.3, lz + 1.5 * sin], [lx + 1.5 * cos, y + 2.3, lz - 1.5 * sin], [0xffe2a0]);
}

function stage(soup: Soup, glow: Soup, ground: Ground, big: boolean): void {
  const w = big ? 11 : 8.4;
  const z = -7;
  const y = Math.max(ground(-w / 2, z), ground(w / 2, z), ground(0, z - 1.6), ground(0, z + 1.6)) + 0.7;
  soup.box(0, y - 0.9, z, w, 1.8, 3.8, 0, PLUM, WOOD);
  soup.box(0, y + 2.3, z - 1.7, w - 0.6, 4.4, 0.16, 0, 0x2b5f66);
  // Sunburst in the house colours
  for (let i = 0; i < 5; i += 1) soup.box((i - 2) * (w / 6.4), y + 2.2, z - 1.58, 0.7, 3.2 - Math.abs(i - 2) * 0.55, 0.06, 0, GAY[i % 4]!);
  for (const s of [-1, 1]) {
    for (const d of [-1.6, 1.6]) soup.box((s * (w - 0.3)) / 2, y + 2.4, z + d, 0.2, 4.8, 0.2, 0, PLUM);
    soup.box(s * (w / 2 - 0.9), y + 0.9, z + 1.1, 1.1, 1.8, 0.9, 0, 0x3a333c);
    soup.box(s * (w / 2 - 0.9), y + 1.25, z + 1.58, 0.75, 0.75, 0.05, 0, 0x6d6470);
    soup.box(s * (w / 2 - 0.9), y + 0.45, z + 1.58, 0.5, 0.5, 0.05, 0, 0x6d6470);
  }
  soup.box(0, y + 4.85, z, w + 0.5, 0.24, 4.2, 0, 0xd9482c, CREAM);
  soup.box(0, y + 4.75, z + 2.1, w + 0.5, 0.6, 0.1, 0, 0xf5b83a);
  for (let i = 0; i < 9; i += 1) glow.box((i - 4) * (w / 9.4), y + 4.75, z + 2.2, 0.28, 0.28, 0.08, 0, i % 2 ? 0xffe9b8 : 0xff8a5a);
  for (let i = 0; i < 4; i += 1) glow.box((i - 1.5) * (w / 4.6), y + 4.55, z + 1.2, 0.34, 0.26, 0.34, 0.4, [0xff7a4a, 0x7fe6dd, 0xffd468, 0xff7a4a][i]!);
  // Drums, keyboard, microphone and guitar on its stand
  soup.box(0, y + 0.45, z - 0.7, 0.9, 0.7, 0.7, 0, 0xd9482c, CREAM);
  for (const s of [-1, 1]) {
    soup.box(s * 0.75, y + 0.65, z - 0.45, 0.5, 0.35, 0.5, 0.3, 0xf5b83a, CREAM);
    soup.box(s * 0.95, y + 1.3, z - 0.75, 0.62, 0.04, 0.62, 0.7, 0xe0b04c);
  }
  soup.box(-2.4, y + 0.95, z + 0.2, 1.5, 0.14, 0.45, 0.2, CREAM, 0x3a333c);
  soup.box(-2.4, y + 0.45, z + 0.2, 0.1, 0.9, 0.1, 0, PLUM);
  soup.box(0.2, y + 0.75, z + 1.2, 0.05, 1.5, 0.05, 0, PLUM);
  soup.box(0.2, y + 1.52, z + 1.2, 0.14, 0.18, 0.14, 0, 0x3a333c);
  soup.box(2.3, y + 0.6, z + 0.4, 0.5, 0.7, 0.14, -0.2, 0xe8652d);
  soup.box(2.3, y + 1.25, z + 0.4, 0.1, 0.8, 0.08, -0.2, DARK_WOOD);
}

/** People in loose rows before the stage. */
const audience = (n: number, wide: number, from: number, depth: number, tx: number, tz: number): Spot[] => Array.from({ length: n }, (_, i) => {
  const x = (between(i * 3 + 1) - 0.5) * wide;
  const z = from + ((i + between(i * 5 + 2)) / n) * depth;
  return [x, z, toward(x, z, tx, tz) + (between(i) - 0.5) * 0.5];
});

const LAYOUTS: Record<Exclude<FestKind, "skate">, (soup: Soup, glow: Soup, ground: Ground) => Spot[]> = {
  fire(soup, _glow, ground) {
    const y = ground(0, 0);
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      soup.box(Math.sin(a) * 0.72, y + 0.1, Math.cos(a) * 0.72, 0.36, 0.28, 0.3, a, i % 2 ? 0x9a8f86 : 0x7f756e);
    }
    for (let i = 0; i < 4; i += 1) soup.box(Math.sin(i * 0.8) * 0.1, y + 0.16 + i * 0.05, Math.cos(i * 0.8) * 0.1, 0.17, 0.17, 1.15, i * 0.8, i % 2 ? WOOD : DARK_WOOD);
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + 0.5;
      const [x, z] = [Math.sin(a) * 2.5, Math.cos(a) * 2.5];
      soup.box(x, ground(x, z) + 0.2, z, 2.0, 0.42, 0.44, a, DARK_WOOD, WOOD);
    }
    return [];
  },
  fest(soup, glow, ground) {
    stage(soup, glow, ground, false);
    [[-8, -1, Math.PI / 2], [-8, 4.6, Math.PI / 2], [8, -1, -Math.PI / 2], [8, 4.6, -Math.PI / 2]].forEach(([x, z, yaw], i) => stall(soup, glow, x!, z!, ground(x!, z!), yaw!, GAY[i]!, false, false));
    const tops = [[-5.6, -4], [5.6, -4], [5.6, 8.4], [-5.6, 8.4]].map(([x, z]): [number, number, number] => {
      pole(soup, x!, z!, ground(x!, z!), 5.2);
      return [x!, ground(x!, z!) + 5.1, z!];
    });
    const colors = [0xffd070, 0xff8a5a, 0x86e6de, 0xfff0cc];
    garland(soup, glow, tops[0]!, tops[2]!, colors);
    garland(soup, glow, tops[1]!, tops[3]!, colors);
    tops.forEach((top, i) => garland(soup, glow, top, tops[(i + 1) % 4]!, colors));
    return [...audience(24, 10, -3.6, 10, 0, -7), [-6, -1, -1.57], [-6.1, 4.3, -1.5], [6, -0.6, 1.57], [6.1, 5, 1.6]];
  },
  concert(soup, glow, ground) {
    stage(soup, glow, ground, true);
    for (const s of [-1, 1]) {
      pole(soup, s * 8, -2, ground(s * 8, -2), 6.4);
      for (let i = 0; i < 3; i += 1) glow.box(s * 8, ground(s * 8, -2) + 6 - i * 0.6, -1.85, 0.5, 0.4, 0.2, 0, [0xfff0d0, 0xffb066, 0x8ae8e0][i]!);
    }
    stall(soup, glow, 8, 7, ground(8, 7), -2.2, GAY[2], false, false);
    return audience(36, 15, -3.8, 11.5, 0, -7);
  },
  wedding(soup, glow, ground) {
    // Arch, flowers and cake: weddingScene.ts
    // Lamps over everybody
    const tops = [[-6.8, -5.4], [6.8, -6.2], [6.8, 8], [-6.8, 8]].map(([x, z]): [number, number, number] => {
      pole(soup, x!, z!, ground(x!, z!), 4.8, WOOD);
      return [x!, ground(x!, z!) + 4.7, z!];
    });
    tops.forEach((top, i) => garland(soup, glow, top, tops[(i + 1) % 4]!, [0xffe2a0, 0xfff0cc, 0xffc98a]));
    garland(soup, glow, tops[0]!, tops[2]!, [0xffe2a0, 0xfff0cc]);
    garland(soup, glow, tops[1]!, tops[3]!, [0xffe2a0, 0xfff0cc]);
    return Array.from({ length: 24 }, (_, i): Spot => {
      const row = Math.floor(i / 6);
      // Everybody beside somebody else
      const k = (i + row * 2 + (row % 2)) % 6;
      const s = k % 2 ? 1 : -1;
      const x = s * (1.95 + Math.floor(k / 2) * 1.15 + between(i) * 0.25);
      const z = -2.2 + row * 1.9 + between(i + 7) * 0.4;
      return [x, z, toward(x, z, 0, -4.6)];
    });
  },
  market(soup, glow, ground) {
    const y = ground(0, 0);
    // The tree: tiers with a jagged hem, ribbons and lamps
    soup.box(0, y + 0.5, 0, 0.6, 1.4, 0.6, 0, DARK_WOOD);
    for (let tier = 0; tier < 5; tier += 1) {
      const r = 2.7 - tier * 0.5;
      const base = y + 1.1 + tier * 1.25;
      for (let k = 0; k < 10; k += 1) {
        const a = (k / 10) * Math.PI * 2 + tier * 0.3;
        const b = ((k + 1) / 10) * Math.PI * 2 + tier * 0.3;
        const m = (a + b) / 2;
        const tip = new THREE.Vector3(0, base + 2.1, 0);
        const p = new THREE.Vector3(Math.sin(a) * r * 0.82, base + 0.24, Math.cos(a) * r * 0.82);
        const q = new THREE.Vector3(Math.sin(b) * r * 0.82, base + 0.24, Math.cos(b) * r * 0.82);
        const out = new THREE.Vector3(Math.sin(m) * r, base - 0.14, Math.cos(m) * r);
        const hint = new THREE.Vector3(Math.sin(m), 0.4, Math.cos(m));
        const green = k % 2 ? 0x2c6b4a : 0x327853;
        soup.tri(tip, p, out, hint, green);
        soup.tri(tip, out, q, hint, green);
        soup.tri(p, q, out, new THREE.Vector3(0, -1, 0), 0x24573d);
        glow.box(out.x * 0.97, out.y + 0.02, out.z * 0.97, 0.2, 0.2, 0.2, m, [0xffdf8f, 0xff7a55, 0xffdf8f, 0x86e6de][(k + tier) % 4]!);
      }
    }
    // Star on top, seen from both sides
    const star = Array.from({ length: 10 }, (_, i) => {
      const a = (i * Math.PI) / 5;
      const r = i % 2 ? 0.34 : 0.85;
      return new THREE.Vector3(Math.sin(a) * r, y + 8.6 + Math.cos(a) * r, 0);
    });
    for (const s of [-1, 1]) star.forEach((p, i) => glow.tri(new THREE.Vector3(0, y + 8.6, s * 0.22), p, star[(i + 1) % 10]!, new THREE.Vector3(0, 0, s), 0xffe08a));
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const [x, z] = [Math.sin(a) * 7.6, Math.cos(a) * 7.6];
      stall(soup, glow, x, z, ground(x, z), a + Math.PI, GAY[i % 4]!, true, true);
      const b = a + Math.PI / 6;
      const [px, pz] = [Math.sin(b) * 7.4, Math.cos(b) * 7.4];
      pole(soup, px, pz, ground(px, pz), 3.6, DARK_WOOD);
      garland(soup, glow, [px, ground(px, pz) + 3.6, pz], [Math.sin(b) * 0.6, y + 6.6, Math.cos(b) * 0.6], [0xffe2a0]);
    }
    return Array.from({ length: 22 }, (_, i): Spot => {
      const a = (i / 22) * Math.PI * 2 + between(i) * 0.2;
      const r = i % 3 === 0 ? 3.6 : 5.3 + between(i + 9) * 0.5;
      return [Math.sin(a) * r, Math.cos(a) * r, i % 3 === 0 ? a + Math.PI : a + (between(i + 3) - 0.5)];
    });
  },
  party(soup, glow, ground) {
    // Bar with a roof of palm leaves
    const y = ground(0, -6.5);
    soup.box(0, y + 0.45, -5.6, 5.4, 1.3, 0.5, 0, WOOD);
    soup.box(0, y + 1.12, -5.55, 5.8, 0.1, 0.8, 0, CREAM);
    for (const x of [-2.7, 2.7]) for (const z of [-7.6, -5.4]) pole(soup, x, z, y, 2.7, DARK_WOOD);
    for (let i = 0; i < 5; i += 1) for (const s of [-1, 1]) soup.box(0, y + 2.7 + i * 0.3, -6.5 + s * (1.75 - i * 0.36), 7 - i * 0.35, 0.22, 0.62, 0, i % 2 ? 0xd8b46a : 0xc79d52);
    for (let i = 0; i < 7; i += 1) soup.box(-2.2 + i * 0.7, y + 1.35, -5.6, 0.16, 0.36, 0.16, 0, [0x2f9c9c, 0xd9482c, 0xf5b83a][i % 3]!);
    garland(soup, glow, [-3.3, y + 2.6, -4.6], [3.3, y + 2.6, -4.6], [0xff8a5a, 0xffd070, 0x86e6de]);
    // Turntable and speakers
    const dj = ground(-6.5, 0);
    soup.box(-6.5, dj + 0.5, 0, 0.9, 1.4, 2.4, 0, 0x2f9c9c, CREAM);
    for (const z of [-2, 2]) {
      soup.box(-6.7, dj + 0.9, z, 0.9, 2.1, 1.0, 0, 0x3a333c);
      soup.box(-6.23, dj + 1.4, z, 0.05, 0.65, 0.65, 0, 0x6d6470);
      soup.box(-6.23, dj + 0.6, z, 0.05, 0.75, 0.75, 0, 0x6d6470);
    }
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      soup.box(Math.sin(a) * 0.95, ground(0, 4.5) + 0.1, 4.5 + Math.cos(a) * 0.95, 0.42, 0.3, 0.34, a, 0x8c827a);
    }
    for (let i = 0; i < 4; i += 1) soup.box(0, ground(0, 4.5) + 0.16 + i * 0.05, 4.5, 0.2, 0.2, 1.5, i * 0.8, i % 2 ? WOOD : DARK_WOOD);
    const tops = [[-7, -4.6], [7, -4.6], [7.4, 6.5], [-7.4, 6.5]].map(([x, z]): [number, number, number] => {
      pole(soup, x!, z!, ground(x!, z!), 4.2, WOOD);
      return [x!, ground(x!, z!) + 4.1, z!];
    });
    garland(soup, glow, tops[1]!, tops[2]!, [0xffd070, 0xff8a5a]);
    garland(soup, glow, tops[0]!, tops[3]!, [0xffd070, 0x86e6de]);
    garland(soup, glow, tops[0]!, tops[2]!, [0xffd070, 0xfff0cc]);
    return [...audience(18, 9, -3.4, 5.6, -6.5, 0), ...Array.from({ length: 9 }, (_, i): Spot => {
      const a = (i / 9) * Math.PI * 2 + 0.2;
      return [Math.sin(a) * 2.9, 4.5 + Math.cos(a) * 2.9, a + Math.PI];
    })];
  },
  surf(soup, glow, ground) {
    const y = ground(0, -3);
    for (const x of [-1.8, 1.8]) for (const z of [-4.6, -1.6]) pole(soup, x, z, y, 3.2, WOOD);
    soup.box(0, y + 2.9, -3.1, 4.4, 0.2, 3.8, 0, DARK_WOOD, WOOD);
    soup.box(0, y + 3.6, -1.3, 4.4, 1.2, 0.12, 0, 0xd9482c);
    for (let i = 0; i < 3; i += 1) soup.box(-1.3 + i * 1.3, y + 3.62, -1.22, 0.9, 0.7, 0.04, 0, CREAM);
    for (const x of [-2.1, 2.1]) for (const z of [-4.8, -1.4]) soup.box(x, y + 4.3, z, 0.12, 2.8, 0.12, 0, PLUM);
    soup.box(0, y + 5.75, -3.1, 5, 0.2, 4.4, 0, 0xf5b83a, CREAM);
    glow.box(0, y + 5.4, -1.0, 3.6, 0.2, 0.1, 0, 0xffe2a0);
    for (let i = 0; i < 7; i += 1) {
      const x = -4.6 - (i % 4) * 0.8;
      const z = -4 + Math.floor(i / 4) * 1.4;
      const base = ground(x, z);
      soup.box(x, base + 1.1, z, 0.52, 2.0, 0.09, 0.2, GAY[i % 4]!);
      soup.box(x, base + 2.2, z, 0.34, 0.5, 0.09, 0.2, GAY[i % 4]!);
      soup.box(x, base + 1.2, z + 0.05, 0.1, 2.1, 0.03, 0.2, CREAM);
    }
    for (const [i, x] of [-9, -5, 5, 9].entries()) {
      const base = ground(x, 5);
      pole(soup, x, 5, base, 5);
      soup.box(x + 0.6, base + 3.7, 5, 1.0, 1.9, 0.05, 0, GAY[i]!);
      soup.box(x + 0.6, base + 3.9, 5, 0.5, 0.5, 0.07, 0, CREAM);
    }
    return Array.from({ length: 24 }, (_, i): Spot => {
      const x = (between(i * 3 + 5) - 0.5) * 16;
      const z = 1.2 + between(i * 7 + 1) * 3.6;
      return [x, z, (between(i) - 0.5) * 0.6];
    });
  },
};

/** Around a skate park: pennants, the table of the judges and people at two fences. */
function parkSide(soup: Soup, glow: Soup, site: NonNullable<ReturnType<typeof skateSite>>, ground: Ground): Spot[] {
  const { x0, x1, z0, z1 } = site.bounds;
  const out = 1.1;
  const corners = [[x0 - out, z0 - out], [x1 + out, z0 - out], [x1 + out, z1 + out], [x0 - out, z1 + out]].map(([x, z]): [number, number, number] => {
    pole(soup, x!, z!, ground(x!, z!), 5.4);
    return [x!, ground(x!, z!) + 5.2, z!];
  });
  corners.forEach((corner, i) => garland(soup, glow, corner, corners[(i + 1) % 4]!, [0xffd070, 0xff8a5a, 0x86e6de, 0xfff0cc]));
  const mid = (x0 + x1) / 2;
  const back = z0 - out - 1.2;
  const y = ground(mid, back);
  soup.box(mid, y + 0.5, back, 4.4, 1.2, 0.8, 0, 0xd9482c, CREAM);
  for (let i = 0; i < 3; i += 1) soup.box(mid - 1.3 + i * 1.3, y + 0.62, back + 0.42, 0.9, 0.6, 0.04, 0, CREAM);
  soup.box(mid, y + 3, back - 0.5, 5.4, 1.3, 0.12, 0, 0x2f9c9c);
  for (let i = 0; i < 6; i += 1) soup.box(mid - 2.1 + i * 0.84, y + 3, back - 0.42, 0.42, 0.7, 0.04, i % 2 ? 0.3 : 0, GAY[i % 4]!);
  for (const s of [-1, 1]) pole(soup, mid + s * 2.6, back - 0.5, y, 3.6);
  const spots: Spot[] = [[mid - 1.2, back - 0.9, 0], [mid, back - 0.9, 0], [mid + 1.2, back - 0.9, 0]];
  for (let i = 0; i < 27; i += 1) {
    const t = between(i * 3 + 4);
    const depth = 0.7 + between(i * 11) * 1.3;
    if (i % 3 === 0) spots.push([x0 - depth, z0 + (z1 - z0) * t, Math.PI / 2]);
    else if (i % 3 === 1) spots.push([x1 + depth, z0 + (z1 - z0) * t, -Math.PI / 2]);
    else spots.push([x0 + (x1 - x0) * t, z1 + depth, Math.PI]);
  }
  return spots;
}
