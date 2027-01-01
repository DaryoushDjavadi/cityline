/** Draws the coast plan: rocks with foam and spray around their feet, dunes, beach life, crabs and the footprints in the sand. */
import * as THREE from "three";
import { CELL_SIZE, ServiceKind, Zone, cityGroundY, isBeach, isLine, isPipe, isRoad, oceanMask, type CityState } from "../../../shared/src/index.ts";
import type { SolidMesh } from "../walk/citySolids.ts";
import { beachModels, rockModels } from "./coastModels.ts";
import { ARCH_LEG, coastPlan, type CoastPlan, type CoastSpot } from "./coastPlan.ts";

const SEA_Y = -0.32;
const STEPS = 220;
/** Seconds a footprint stays on dry sand. */
const STEP_LIFE = 45;
/** Small things vanish from this far away; nobody sees a shell from the sky. */
const NEAR = 330;

/** Height the last wave reached on the sand here. The ground shader draws the same line. */
export function washHeight(x: number, z: number, time: number): number {
  const p = time * 0.62 + Math.sin(x * 0.031) * 2.1 + Math.sin(z * 0.027 + 1.3) * 2.1 + Math.sin((x + z) * 0.083) * 0.6;
  return -0.14 + 0.2 * Math.pow(0.5 + 0.5 * Math.sin(p), 1.5);
}
export const WASH_GLSL = `
  float washHeight(vec2 p, float t) {
    float a = t * 0.62 + sin(p.x * 0.031) * 2.1 + sin(p.y * 0.027 + 1.3) * 2.1 + sin((p.x + p.y) * 0.083) * 0.6;
    return -0.14 + 0.2 * pow(0.5 + 0.5 * sin(a), 1.5);
  }`;

const FOAM_NOISE = `
  float fHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float fNoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }`;

const ROCK_TINT: Record<string, [rough: number, soft: number]> = {
  arid: [0xc67c56, 0xe6ab7a],
  alpine: [0x9a9aa0, 0xc2c0bc],
  tropical: [0x978f88, 0xdcc4a0],
  archipelago: [0xa19a92, 0xe4d2b0],
  temperate: [0x9c9690, 0xcfc0a8],
};
const SAND_TINT: Record<string, number> = { arid: 0xe8cea0, alpine: 0xc2b89e, tropical: 0xf5e2b2, archipelago: 0xf2e1b2, temperate: 0xead6a0 };

type RockKind = keyof typeof rockModels;
type BeachKind = keyof typeof beachModels;

export class CoastDecor {
  readonly group = new THREE.Group();
  /** For walking and climbing on it. */
  readonly solids: SolidMesh[] = [];
  private readonly rocks = new Map<RockKind, THREE.InstancedMesh>();
  private readonly beach = new Map<BeachKind, THREE.InstancedMesh>();
  private readonly foam: THREE.InstancedMesh;
  private readonly spray: THREE.InstancedMesh;
  private readonly prints: THREE.InstancedMesh;
  private readonly printBorn = new Float32Array(STEPS).fill(-1e6);
  private readonly time: { value: number };
  private readonly shade = { value: 1 };
  private plan: CoastPlan | null = null;
  private stamp = "";
  private nextPrint = 0;
  private lastPrint = -1e6;
  private readonly feet = new Map<string, { x: number; z: number; left: boolean }>();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly e = new THREE.Euler();
  private readonly c = new THREE.Color();
  private readonly c2 = new THREE.Color();

  constructor(time: { value: number }) {
    this.time = time;
    const stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, flatShading: true });
    const goods = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
    const own = (geometry: THREE.BufferGeometry, material: THREE.Material, cap: number): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(geometry, material, cap);
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    for (const kind of Object.keys(rockModels) as RockKind[]) {
      const mesh = own(rockModels[kind](), stone, kind === "arch" || kind === "grotto" ? 6 : 160);
      mesh.castShadow = mesh.receiveShadow = true;
      this.rocks.set(kind, mesh);
      if (kind !== "pool") this.solids.push({ mesh });
    }
    const crabs = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
    crabs.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.time;
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;").replace("#include <begin_vertex>", `#include <begin_vertex>
        // Run sideways, stop, wave, run back
        float beat = uTime * 0.35 + instanceMatrix[3][0] * 0.7 + instanceMatrix[3][2] * 0.9;
        float run = abs(fract(beat) * 2.0 - 1.0);
        float go = smoothstep(0.25, 0.75, run);
        float busy = step(0.25, run) * step(run, 0.75);
        transformed.x += (go - 0.5) * 3.2;
        transformed.y += busy * abs(sin(uTime * 22.0 + position.x * 9.0)) * 0.035;`);
    };
    for (const kind of Object.keys(beachModels) as BeachKind[]) {
      const mesh = own(beachModels[kind](), kind === "crab" ? crabs : goods, kind === "finds" || kind === "dune" || kind === "crab" ? 160 : 70);
      mesh.receiveShadow = true;
      mesh.castShadow = kind === "towels" || kind === "towels2" || kind === "volley";
      this.beach.set(kind, mesh);
    }
    const uniforms = { uTime: this.time, uShade: this.shade };
    const disc = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
    this.foam = own(disc, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms,
      vertexShader: `
        varying vec2 vAt; varying vec2 vWorld; varying float vSize;
        void main() {
          vAt = position.xz;
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vWorld = w.xz;
          vSize = length(instanceMatrix[0].xyz);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        uniform float uTime; uniform float uShade;
        varying vec2 vAt; varying vec2 vWorld; varying float vSize;
        ${FOAM_NOISE}
        void main() {
          float r = length(vAt);
          float swell = 0.5 + 0.5 * sin(uTime * 1.1 + vSize * 5.0);
          float n = fNoise(vWorld * 0.7 + vec2(uTime * 0.16, -uTime * 0.12)) * 0.62 + fNoise(vWorld * 1.9 - uTime * 0.2) * 0.38;
          // Thick white at the foot of the rock, rings that run outwards and tear
          float foot = smoothstep(0.78 + swell * 0.1, 0.5, r + (n - 0.5) * 0.35);
          float ring = smoothstep(0.55, 0.95, sin(r * 15.0 - uTime * 1.7 + n * 3.5)) * smoothstep(1.0, 0.7, r) * smoothstep(0.42, 0.6, n);
          float a = max(foot * smoothstep(0.24, 0.52, n + swell * 0.12), ring * 0.6);
          if (a < 0.02) discard;
          gl_FragColor = vec4(vec3(0.95, 0.98, 1.0) * uShade, a * 0.85);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), 300);
    this.foam.renderOrder = 3;
    this.spray = own(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms,
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv; varying float vLife; varying float vSeed;
        void main() {
          vec3 at = instanceMatrix[3].xyz;
          float size = length(instanceMatrix[0].xyz);
          vSeed = fract(sin(dot(at.xz, vec2(12.98, 78.23))) * 43758.5453);
          // A breaker every six to nine seconds, the splash itself is short
          float beat = fract(uTime / (6.0 + 3.0 * vSeed) + vSeed);
          vLife = clamp(beat / 0.24, 0.0, 1.0);
          vUv = uv;
          float grow = (0.35 + 0.65 * sqrt(vLife)) * step(beat, 0.24);
          vec4 mv = viewMatrix * modelMatrix * vec4(at, 1.0);
          vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
          mv.xyz += vec3(position.x * size * 1.25 * grow, 0.0, 0.0) + up * position.y * size * grow * (1.0 - 0.45 * vLife * vLife);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uShade;
        varying vec2 vUv; varying float vLife; varying float vSeed;
        ${FOAM_NOISE}
        void main() {
          vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
          // Fans out from the foot into drops
          float fan = p.x / (0.35 + 0.75 * p.y);
          float edge = 1.0 - smoothstep(0.55, 1.0, abs(fan));
          float n = fNoise(vec2(fan * 7.0 + vSeed * 40.0, p.y * 5.0 - vLife * 4.0)) * 0.6 + fNoise(vec2(p.x * 17.0, p.y * 15.0 - vLife * 9.0) + vSeed * 20.0) * 0.4;
          float body = edge * (1.0 - smoothstep(0.45, 1.0, p.y)) * smoothstep(0.0, 0.08, p.y);
          float a = smoothstep(0.42 + vLife * 0.3, 0.75 + vLife * 0.2, n + body * 0.42) * body * (1.0 - vLife * vLife);
          if (a < 0.02) discard;
          gl_FragColor = vec4(vec3(0.96, 0.985, 1.0) * uShade, a * 0.9);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), 240);
    this.spray.renderOrder = 5;
    const foot = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2);
    const born = new THREE.InstancedBufferAttribute(this.printBorn, 1);
    born.setUsage(THREE.DynamicDrawUsage);
    foot.setAttribute("aBorn", born);
    this.prints = own(foot, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms,
      vertexShader: `
        uniform float uTime; attribute float aBorn;
        varying vec2 vAt; varying float vA;
        void main() {
          vAt = position.xz;
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          float age = uTime - aBorn;
          vA = 1.0 - smoothstep(${(STEP_LIFE * 0.6).toFixed(1)}, ${STEP_LIFE.toFixed(1)}, age);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        uniform float uShade;
        varying vec2 vAt; varying float vA;
        void main() {
          float r = length(vAt);
          gl_FragColor = vec4(vec3(0.16, 0.1, 0.055) * uShade * uShade, smoothstep(1.0, 0.55, r) * 0.42 * vA);
          #include <colorspace_fragment>
        }`,
    }), STEPS);
    this.prints.renderOrder = 2;
  }

  private put(mesh: THREE.InstancedMesh, x: number, y: number, z: number, yaw: number, size: number, tint?: THREE.Color): void {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    this.e.set(0, yaw, 0);
    this.m.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e), this.s.setScalar(size));
    mesh.setMatrixAt(mesh.count, this.m);
    if (tint) mesh.setColorAt(mesh.count, tint);
    mesh.count += 1;
  }

  /** Does the plan want this beach cell for itself? Then the usual bits and pieces stay away. */
  claims(city: CityState, cell: number): boolean {
    return coastPlan(city).claimed.has(cell);
  }

  private free(city: CityState, spot: CoastSpot): boolean {
    const i = spot.cell;
    if (!isBeach(city, i)) return oceanMask(city)[i] === 1 && !isRoad(city, i);
    return !isRoad(city, i) && !isLine(city, i) && !isPipe(city, i) && city.zones[i] === Zone.None && city.services[i] === ServiceKind.None;
  }

  /** After something was built or dug: only the list of spots is looked at, and drawn anew when one of them changed. */
  sync(city: CityState): boolean {
    const plan = coastPlan(city);
    let stamp = "";
    const open = plan.spots.map((spot) => {
      const yes = this.free(city, spot);
      stamp += yes ? "1" : "0";
      return yes;
    });
    if (plan === this.plan && stamp === this.stamp) return false;
    this.plan = plan;
    this.stamp = stamp;
    const all = [...this.rocks.values(), ...this.beach.values(), this.foam, this.spray];
    for (const mesh of all) mesh.count = 0;
    const biome = city.gen?.biome ?? "temperate";
    const [rough, soft] = ROCK_TINT[biome] ?? ROCK_TINT.temperate!;
    const sand = new THREE.Color(SAND_TINT[biome] ?? SAND_TINT.temperate!);
    plan.spots.forEach((spot, k) => {
      if (open[k]) this.place(city, spot, this.c.set(soft).lerp(this.c2.set(rough), spot.north * 0.85 + spot.dice * 0.15), sand);
    });
    for (const mesh of all) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    return true;
  }

  private place(city: CityState, spot: CoastSpot, stone: THREE.Color, sand: THREE.Color): void {
    const { kind, x, z, yaw, size, dice } = spot;
    if (kind === "cliff" || kind === "pool") {
      const y = kind === "cliff" ? Math.min(cityGroundY(city, x, z), 0.4) - 0.35 : cityGroundY(city, x, z) - 0.02;
      this.put(this.rocks.get(kind)!, x, y, z, yaw, size, kind === "pool" ? this.c2.copy(stone).lerp(sand, 0.45) : stone);
      const [fx, fz] = [x + Math.sin(yaw) * 5.2, z + Math.cos(yaw) * 5.2];
      if (kind === "cliff") {
        this.put(this.foam, fx, SEA_Y + 0.27, fz, yaw, 5.6 * size);
        this.put(this.spray, fx - Math.sin(yaw) * 1.6 + Math.cos(yaw) * (dice - 0.5) * 6, -0.3, fz - Math.cos(yaw) * 1.6 - Math.sin(yaw) * (dice - 0.5) * 6, 0, (3 + spot.north * 3.2) * size);
      } else this.crabs(city, spot, 2);
      return;
    }
    if (kind === "needle" || kind === "stack" || kind === "arch" || kind === "grotto" || kind === "boulders") {
      this.put(this.rocks.get(kind)!, x, SEA_Y - (kind === "boulders" ? 0.05 : 0.4), z, yaw, size, stone);
      const feet: [number, number, number][] = kind === "arch" || kind === "grotto"
        ? [-1, 1].map((side) => [x + Math.cos(yaw) * side * ARCH_LEG * size, z - Math.sin(yaw) * side * ARCH_LEG * size, (kind === "grotto" ? 7 : 4.6) * size])
        : [[x, z, (kind === "stack" ? 6 : kind === "needle" ? 4.8 : 3.1) * size]];
      for (const [fx, fz, r] of feet) {
        this.put(this.foam, fx, SEA_Y + 0.24, fz, yaw, r);
        if (kind !== "boulders") this.put(this.spray, fx + Math.sin(dice * 40) * r * 0.45, SEA_Y - 0.1, fz + Math.cos(dice * 40) * r * 0.45, 0, r * (0.55 + spot.north * 0.5));
      }
      return;
    }
    const y = cityGroundY(city, x, z);
    if (kind === "towels") this.put(this.beach.get(dice < 0.5 ? "towels" : "towels2")!, x, y, z, yaw, size);
    else this.put(this.beach.get(kind)!, x, y - 0.01, z, yaw, size, kind === "dune" ? sand : undefined);
    if (kind === "finds" && dice < 0.45) this.crabs(city, spot, 1);
  }

  private crabs(city: CityState, spot: CoastSpot, count: number): void {
    for (let k = 0; k < count; k += 1) {
      const x = spot.x + Math.cos(spot.yaw + k * 2.6) * 2.4;
      const z = spot.z + Math.sin(spot.yaw + k * 2.6) * 2.4;
      this.put(this.beach.get("crab")!, x, cityGroundY(city, x, z) + 0.01, z, spot.yaw, 1.15 + spot.dice * 0.4);
    }
  }

  /** Meshes with many copies and how finely their far twins are made (0 = no twin, only left out when out of sight). */
  *plenty(): Iterable<[THREE.InstancedMesh, number]> {
    for (const mesh of this.rocks.values()) yield [mesh, 2];
    for (const [kind, mesh] of this.beach) yield [mesh, kind === "crab" || kind === "volley" ? 0 : 3];
  }

  /** Cheap things per picture only: what is too small to see from here is not drawn at all. */
  update(camera: THREE.Vector3, focusDistance: number, night: number, low: boolean): void {
    this.shade.value = 1 - night * 0.62;
    const near = focusDistance < (low ? NEAR * 0.6 : NEAR);
    for (const [kind, mesh] of this.beach) mesh.visible = mesh.count > 0 && (kind === "dune" || near);
    this.foam.visible = this.foam.count > 0 && focusDistance < 700;
    this.spray.visible = this.spray.count > 0 && focusDistance < (low ? 260 : 520);
    this.prints.visible = this.prints.count > 0 && camera.y < 60 && this.time.value - this.lastPrint < STEP_LIFE;
    if (this.prints.visible) this.washAway();
  }

  /** The wave takes the prints it runs over. */
  private washAway(): void {
    const at = this.prints.instanceMatrix.array;
    let gone = false;
    for (let k = 0; k < this.prints.count; k += 1) {
      if (this.printBorn[k]! < -1e5 || at[k * 16 + 13]! - 0.02 > washHeight(at[k * 16 + 12]!, at[k * 16 + 14]!, this.time.value)) continue;
      this.printBorn[k] = -1e6;
      gone = true;
    }
    if (gone) this.prints.geometry.getAttribute("aBorn").needsUpdate = true;
  }

  /** Somebody walks here. A print every step, on open sand only. */
  walk(city: CityState, who: string, x: number, y: number, z: number): void {
    const last = this.feet.get(who);
    if (!last) return void this.feet.set(who, { x, z, left: false });
    const dx = x - last.x;
    const dz = z - last.z;
    const far = dx * dx + dz * dz;
    if (far < 0.62) return;
    last.x = x;
    last.z = z;
    last.left = !last.left;
    if (far > 9) return;
    const cx = Math.floor(x / CELL_SIZE + city.width / 2);
    const cy = Math.floor(z / CELL_SIZE + city.height / 2);
    if (cx < 0 || cy < 0 || cx >= city.width || cy >= city.height) return;
    const cell = cy * city.width + cx;
    if (!isBeach(city, cell) || isRoad(city, cell)) return;
    const yaw = Math.atan2(dx, dz);
    const side = last.left ? 0.15 : -0.15;
    const [px, pz] = [x + Math.cos(yaw) * side, z - Math.sin(yaw) * side];
    const ground = cityGroundY(city, px, pz);
    // In the air or up on a rock
    if (Math.abs(y - ground) > 0.3) return;
    this.e.set(0, yaw, 0);
    this.m.compose(this.v.set(px, ground + 0.02, pz), this.q.setFromEuler(this.e), this.s.set(0.13, 1, 0.24));
    const k = this.nextPrint;
    this.nextPrint = (k + 1) % STEPS;
    this.prints.setMatrixAt(k, this.m);
    this.prints.count = Math.max(this.prints.count, k + 1);
    this.printBorn[k] = this.lastPrint = this.time.value;
    this.prints.instanceMatrix.needsUpdate = true;
    this.prints.geometry.getAttribute("aBorn").needsUpdate = true;
  }
}
