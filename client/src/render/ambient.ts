import * as THREE from "three";
import { finishInstances } from "./instanceUpload.ts";
import { compose, type Part } from "./models.ts";
import { homeShift } from "./constructionLayout.ts";
import { baseKey, designKey, lookKey, variantSmoke, type SmokeOutlet } from "./buildingVariants.ts";
import { CELL_SIZE, ServiceKind, Zone, cellCoords, cellToWorld, cityBuildingRot, cityRotYaw, defaultCityBuildingRot, isRoad, worldToCell, type CityState } from "../../../shared/src/index.ts";

/**
 * Ambient life that has no simulation meaning: residents chatting in front of
 * houses, park visitors, queues at the Ferris wheel, chimney smoke and birds.
 * Everything is instanced; per-frame work is a handful of matrix writes.
 */

export interface Lingerer {
  x: number;
  y: number;
  z: number;
  rotY: number;
  pose: "idle" | "sit";
  color: number;
  child: boolean;
  phase: number;
}

export interface SmokeSource {
  x: number;
  y: number;
  z: number;
  phase: number;
  size: number;
  puffs: number;
  tint: number;
}

interface Flock {
  x: number;
  z: number;
  y: number;
  radius: number;
  speed: number;
  birds: number;
  phase: number;
  gull: boolean;
}

interface BalloonRoute {
  x: number;
  z: number;
  y: number;
  radius: number;
  speed: number;
  phase: number;
  color: number;
  scale: number;
}

export interface AmbientBalloonInfo {
  index: number;
  x: number;
  y: number;
  z: number;
  color: number;
  scale: number;
}

interface FireflySpot {
  x: number;
  y: number;
  z: number;
  phase: number;
}

const CLOTHES = [0xd45a3c, 0x2f7d9a, 0x3d8a4a, 0xa85a8a, 0xe2a03a, 0x3d4a8a, 0xf2efe8, 0x7a5a9a, 0xe27a5a];
const DIRS = [
  { dx: 0, dy: 1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: -1 },
  { dx: -1, dy: 0 },
];

function mix(n: number): number {
  let h = n | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Population-dependent multiplier for street traffic (more people → busier streets). */
export function crowdScale(population: number): number {
  return Math.max(0.75, Math.min(1.6, 0.75 + population / 1800));
}

/** Where smoke leaves the model (local space, the model turns with its street) and how it looks per building. */
const SMOKE: Record<string, { size: number; puffs: number; tint: number }> = {
  cottage: { size: 0.55, puffs: 3, tint: 0xf4f0ea },
  workshop: { size: 0.7, puffs: 3, tint: 0xe6e2dc },
  factory: { size: 0.85, puffs: 4, tint: 0xd8d4d0 },
  plant: { size: 1.2, puffs: 4, tint: 0xd2cec8 },
  power: { size: 1.2, puffs: 6, tint: 0xeeeae4 },
  coalPlant: { size: 1.35, puffs: 6, tint: 0x857c7c },
  lumber: { size: 0.5, puffs: 3, tint: 0xf0ece5 },
  lumberSawmill: { size: 0.6, puffs: 3, tint: 0xf0ece5 },
};
const OUTLETS: Record<string, SmokeOutlet[]> = {
  cottage: [{ x: 1.78, y: 5.61, z: 0.42 }],
  workshop: [{ x: 1.9, y: 6.81, z: -1.75 }],
  factory: [{ x: 2.25, y: 10.4, z: -2.35 }, { x: -2.9, y: 8.5, z: -2.35 }],
  plant: [{ x: -3.1, y: 12, z: -1.8 }],
  power: [{ x: 2.2, y: 10.94, z: -0.6 }],
  coalPlant: [{ x: 2.7, y: 12.1, z: -2.6 }, { x: 0.9, y: 10, z: -3.3 }],
  lumber: [{ x: -3.1, y: 3.65, z: -1.9 }],
  lumberSawmill: [{ x: -3.1, y: 3.65, z: -1.9 }, { x: 3.55, y: 4.82, z: -2.45 }],
};

/** Smoke outlets of the very model that stands on the lot; designs without a chimney have none. */
export function smokeOutlets(key: string): SmokeOutlet[] {
  return variantSmoke(key) ?? OUTLETS[key] ?? OUTLETS[baseKey(key)] ?? [];
}

function chimneyKey(city: CityState, index: number): string | null {
  if (city.services[index] === ServiceKind.Power) return "power";
  if (city.services[index] === ServiceKind.CoalPlant) return "coalPlant";
  const level = city.levels[index];
  if (level <= 0) return null;
  const plain = city.zones[index] === Zone.Residential && level <= 2 ? "cottage" : city.zones[index] === Zone.Industrial ? (level <= 2 ? "workshop" : level <= 4 ? "factory" : "plant") : null;
  if (plain) {
    const look = city.progress?.looks?.[index];
    return look ? lookKey(designKey(city, index, plain), look) : designKey(city, index, plain);
  }
  if (city.zones[index] === Zone.Lumber) return (city.skills[index] & 0b1000) !== 0 ? "lumberSawmill" : "lumber";
  return null;
}

function roadSide(city: CityState, index: number): { dx: number; dy: number } | null {
  const { x, y } = cellCoords(city, index);
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
    if (isRoad(city, ny * city.width + nx)) return dir;
  }
  return null;
}

export interface AmbientPlan {
  people: Lingerer[];
  smoke: SmokeSource[];
  flocks: Flock[];
  balloons: BalloonRoute[];
  fireflies: FireflySpot[];
}

/**
 * Rebuilt only when the city changes (or every in-game hour for the crowd mix).
 * `activity` is the climate street activity (high by day, low at night).
 */
export function planAmbient(
  city: CityState,
  heightOf: (index: number) => number,
  activity: number,
  budget: { people: number; smoke: number; flocks: number },
  night: boolean,
): AmbientPlan {
  const people: Lingerer[] = [];
  const smoke: SmokeSource[] = [];
  const parks: number[] = [];
  const harbors: number[] = [];
  let sumX = 0;
  let sumZ = 0;
  let built = 0;
  const shift = Math.floor(city.tick / 50);
  const count = city.width * city.height;
  const chance = Math.round(14 + activity * 50);
  let smokePuffs = 0;

  const add = (entry: Lingerer) => {
    if (people.length < budget.people) people.push(entry);
  };

  for (let index = 0; index < count; index += 1) {
    const service = city.services[index];
    const key = chimneyKey(city, index);
    if (key && smokePuffs < budget.smoke) {
      // Not every cottage burns a fire; industry always smokes.
      const base = baseKey(key);
      const outlets = base !== "cottage" || mix(index * 7 + 3) % 3 === 0 ? smokeOutlets(key) : [];
      if (outlets.length > 0) {
        const { x, y } = cellCoords(city, index);
        const world = cellToWorld(city, x, y);
        const gy = heightOf(index);
        const look = SMOKE[base]!;
        const yaw = cityRotYaw(cityBuildingRot(city, index) ?? defaultCityBuildingRot(city, index));
        const cos = Math.cos(yaw);
        const sin = Math.sin(yaw);
        const shift = homeShift(base);
        for (const top of outlets) {
          const lx = top.x + shift.x;
          const lz = top.z + shift.z;
          smoke.push({ ...look, x: world.x + lx * cos + lz * sin, y: gy + top.y, z: world.z - lx * sin + lz * cos, phase: (mix(index * 13) % 100) / 100 });
          smokePuffs += look.puffs;
        }
      }
    }
    if (service === ServiceKind.Park) parks.push(index);
    if (service === ServiceKind.Harbor) harbors.push(index);
    if (city.levels[index] > 0 || service !== ServiceKind.None) {
      const { x, y } = cellCoords(city, index);
      const world = cellToWorld(city, x, y);
      sumX += world.x;
      sumZ += world.z;
      built += 1;
    }

    // Residents in front of their houses.
    if (city.zones[index] === Zone.Residential && city.levels[index] > 0) {
      const roll = mix(index * 31 + shift) % 100;
      if (roll >= chance) continue;
      if (!roadSide(city, index)) continue;
      const yaw = cityRotYaw(cityBuildingRot(city, index) ?? defaultCityBuildingRot(city, index));
      const side = { dx: Math.round(Math.sin(yaw)), dy: Math.round(Math.cos(yaw)) };
      const { x, y } = cellCoords(city, index);
      const world = cellToWorld(city, x, y);
      const gy = heightOf(index);
      const front = CELL_SIZE * 0.47;
      // In the gap of the fence, on the path to the front door
      const lat = { x: side.dy, z: -side.dx };
      const door = homeShift("cottage").x;
      const pair = city.levels[index] >= 2 || roll % 2 === 0 ? 2 : 1;
      for (let k = 0; k < pair; k += 1) {
        const spread = (k === 0 ? -1 : 1) * (pair === 2 ? 0.6 : 0) + ((roll % 5) - 2) * 0.1 + door;
        const px = world.x + side.dx * front + lat.x * spread;
        const pz = world.z + side.dy * front + lat.z * spread;
        // Pairs face each other, singles look at the street.
        const face = pair === 2 ? Math.atan2(-lat.x * (k === 0 ? -1 : 1), -lat.z * (k === 0 ? -1 : 1)) : Math.atan2(side.dx, side.dy);
        const child = !night && k === 1 && roll % 3 === 0;
        add({ x: px, y: gy, z: pz, rotY: face, pose: "idle", color: CLOTHES[mix(index * 5 + k) % CLOTHES.length], child, phase: (roll + k * 17) / 10 });
      }
    }
  }

  const ringAt = (index: number, n: number, radius: number, sitShare: number, salt: number) => {
    const { x, y } = cellCoords(city, index);
    const world = cellToWorld(city, x, y);
    const gy = heightOf(index);
    for (let k = 0; k < n; k += 1) {
      const h = mix(index * 97 + k * 11 + salt + shift);
      const angle = (k / n) * Math.PI * 2 + (h % 60) / 60;
      const r = radius * (0.65 + ((h >>> 8) % 40) / 100);
      const px = world.x + Math.cos(angle) * r;
      const pz = world.z + Math.sin(angle) * r;
      const pose = (h % 100) / 100 < sitShare ? "sit" : "idle";
      // Face inward (towards the attraction / each other).
      const rotY = Math.atan2(world.x - px, world.z - pz) + (((h >>> 4) % 7) - 3) * 0.12;
      add({ x: px, y: gy + (pose === "sit" ? 0.02 : 0), z: pz, rotY, pose, color: CLOTHES[h % CLOTHES.length], child: !night && h % 5 === 0, phase: (h % 100) / 13 });
    }
  };

  const crowd = (base: number) => Math.max(night ? 1 : 2, Math.round(base * (0.3 + activity * 0.9)));
  for (const park of parks) ringAt(park, crowd(6), CELL_SIZE * 0.34, 0.45, 1);
  for (let index = 0; index < count; index += 1) {
    const service = city.services[index];
    if (service === ServiceKind.Wheel) {
      // Queue in front of the wheel plus onlookers.
      const { x, y } = cellCoords(city, index);
      const world = cellToWorld(city, x, y);
      const gy = heightOf(index);
      const queue = crowd(7);
      for (let k = 0; k < queue; k += 1) {
        add({ x: world.x - 2.6 + k * 0.95, y: gy, z: world.z + CELL_SIZE * 0.42, rotY: -Math.PI / 2, pose: "idle", color: CLOTHES[mix(index + k * 3) % CLOTHES.length], child: !night && k % 3 === 1, phase: k * 0.7 });
      }
      ringAt(index, crowd(4), CELL_SIZE * 0.5, 0, 7);
    } else if (service === ServiceKind.CityHall) {
      ringAt(index, crowd(9), CELL_SIZE * 0.5, 0.15, 3);
    } else if (service === ServiceKind.Tower) {
      ringAt(index, crowd(5), CELL_SIZE * 0.48, 0, 5);
    }
  }

  /** Balloons and gulls keep clear of the mountains on their round. */
  const above = (x: number, z: number, radius: number, y: number): number => {
    let ground = 0;
    for (let k = 0; k < 24; k += 1) {
      const spot = worldToCell(city, x + Math.cos((k / 24) * Math.PI * 2) * radius, z + Math.sin((k / 24) * Math.PI * 2) * radius);
      if (spot) ground = Math.max(ground, heightOf(spot.y * city.width + spot.x));
    }
    return Math.max(y, ground + 14);
  };
  const flocks: Flock[] = [];
  if (budget.flocks > 0) {
    const cx = built > 0 ? sumX / built : 0;
    const cz = built > 0 ? sumZ / built : 0;
    // Always include a coastal/island gull flock circling gracefully over the town & shoreline
    flocks.push({ x: cx + 28, z: cz + 22, y: 26, radius: 32, speed: 0.24, birds: 8, phase: 0.4, gull: true });
    for (const harbor of harbors.slice(0, 2)) {
      const { x, y } = cellCoords(city, harbor);
      const world = cellToWorld(city, x, y);
      flocks.push({ x: world.x, z: world.z, y: 17, radius: 18, speed: 0.34, birds: 7, phase: harbor % 7, gull: true });
    }
    for (const park of parks.slice(0, 2)) {
      const { x, y } = cellCoords(city, park);
      const world = cellToWorld(city, x, y);
      flocks.push({ x: world.x, z: world.z, y: 21, radius: 15, speed: -0.28, birds: 6, phase: park % 5, gull: false });
    }
    // Second distant sea-breeze gull flock on opposite side of the island
    flocks.push({ x: cx - 42, z: cz - 30, y: 31, radius: 36, speed: -0.19, birds: 6, phase: 2.6, gull: true });
  }
  const cx = built > 0 ? sumX / built : 0;
  const cz = built > 0 ? sumZ / built : 0;
  // 0.156: Scenic Parkschild hot-air balloons drifting gently over the island & parks
  const balloons: BalloonRoute[] = [];
  {
    const balloonPalette = [0xd8412f, 0x2f9c8f, 0xf0ad34];
    const balloonCount = budget.flocks >= 3 ? 3 : 2;
    for (let b = 0; b < balloonCount; b += 1) {
      balloons.push({
        x: cx + (b === 0 ? -14 : b === 1 ? 28 : -38),
        z: cz + (b === 0 ? 14 : b === 1 ? -22 : -28),
        y: 31 + b * 5.5,
        radius: 22 + b * 10,
        speed: (b % 2 === 0 ? 1 : -1) * (0.042 + b * 0.011),
        phase: b * 2.15 + 0.5,
        color: balloonPalette[b % balloonPalette.length]!,
        scale: 0.96 + (b % 2) * 0.16,
      });
    }
  }

  for (const route of [...flocks, ...balloons]) route.y = above(route.x, route.z, route.radius, route.y);

  // 0.156: Warm meadow & lakeshore fireflies for golden hour, dusk and night
  const fireflies: FireflySpot[] = [];
  const fireflyMax = budget.flocks >= 5 ? 120 : budget.flocks >= 3 ? 72 : 36;
  const stride = Math.max(1, Math.floor(count / 420));
  for (let index = 0; index < count && fireflies.length < fireflyMax; index += stride) {
    if (city.terrain[index] !== 0) continue;
    const isPark = city.services[index] === ServiceKind.Park;
    if (!isPark && (city.levels[index] > 0 || city.roads[index] > 0 || city.services[index] !== ServiceKind.None)) continue;
    const h = mix(index * 47 + 19);
    if (!isPark && (h % 5) !== 0) continue;
    const { x, y } = cellCoords(city, index);
    const world = cellToWorld(city, x, y);
    const gy = heightOf(index);
    const ox = (((h >>> 4) % 80) / 80 - 0.5) * CELL_SIZE * 0.85;
    const oz = (((h >>> 12) % 80) / 80 - 0.5) * CELL_SIZE * 0.85;
    fireflies.push({
      x: world.x + ox,
      y: gy + 0.85 + ((h >>> 20) % 20) * 0.1,
      z: world.z + oz,
      phase: (h % 1000) / 1000,
    });
  }

  return { people, smoke, flocks: flocks.slice(0, Math.max(budget.flocks, 4)), balloons, fireflies };
}

function birdGeometry(): THREE.BufferGeometry {
  // Sculpted gull silhouette: slender body + angled inner and outer swept wings.
  // Flapping animates Y scale while gliding flattens the dihedral gracefully.
  const geo = new THREE.BufferGeometry();
  const v = new Float32Array([
    // Body / tail diamond
    0, 0.04, 0.72, -0.18, 0, -0.15, 0.18, 0, -0.15,
    0, 0.02, -0.68, 0.18, 0, -0.15, -0.18, 0, -0.15,
    // Left inner wing
    -0.12, 0.03, 0.25, -0.95, 0.36, 0.08, -0.12, 0.01, -0.22,
    // Left outer swept tip
    -0.95, 0.36, 0.08, -1.85, 0.16, -0.38, -0.12, 0.01, -0.22,
    // Right inner wing
    0.12, 0.03, 0.25, 0.12, 0.01, -0.22, 0.95, 0.36, 0.08,
    // Right outer swept tip
    0.95, 0.36, 0.08, 0.12, 0.01, -0.22, 1.85, 0.16, -0.38,
  ]);
  geo.setAttribute("position", new THREE.BufferAttribute(v, 3));
  geo.computeVertexNormals();
  return geo;
}

/** 0.156: Handcrafted studio hot-air balloon (teardrop envelope + brass equatorial trim + wicker basket). */
function balloonGeometry(): THREE.BufferGeometry {
  const env = 0xf8f3e8;
  const envShade = 0xe3dac6;
  const trim = 0xd9c698;
  const basket = 0x5c3e24;
  const rope = 0x3b2c1e;
  const parts: Part[] = [
    { shape: "sphere", x: 0, y: 4.5, z: 0, sx: 2.35, sy: 2.55, sz: 2.35, color: env },
    { shape: "sphere", x: 0, y: 3.15, z: 0, sx: 1.85, sy: 1.65, sz: 1.85, color: envShade },
    { shape: "cyl", x: 0, y: 2.05, z: 0, sx: 1.02, sy: 0.72, sz: 1.02, color: envShade },
    { shape: "cyl", x: 0, y: 4.45, z: 0, sx: 2.42, sy: 0.36, sz: 2.42, color: trim },
    { shape: "cyl", x: 0, y: 7.05, z: 0, sx: 0.72, sy: 0.18, sz: 0.72, color: trim },
    { shape: "cyl", x: 0.44, y: 1.28, z: 0.44, sx: 0.05, sy: 1.05, sz: 0.05, color: rope, rz: 0.18, rx: -0.18 },
    { shape: "cyl", x: -0.44, y: 1.28, z: 0.44, sx: 0.05, sy: 1.05, sz: 0.05, color: rope, rz: -0.18, rx: -0.18 },
    { shape: "cyl", x: 0.44, y: 1.28, z: -0.44, sx: 0.05, sy: 1.05, sz: 0.05, color: rope, rz: 0.18, rx: 0.18 },
    { shape: "cyl", x: -0.44, y: 1.28, z: -0.44, sx: 0.05, sy: 1.05, sz: 0.05, color: rope, rz: -0.18, rx: 0.18 },
    { shape: "box", x: 0, y: 0.42, z: 0, sx: 1.05, sy: 0.82, sz: 1.05, color: basket },
    { shape: "box", x: 0, y: 0.84, z: 0, sx: 1.14, sy: 0.12, sz: 1.14, color: trim },
  ];
  return compose(parts);
}

/** 0.158: Smooth, slightly lumpy smoke puff (subdivided icosahedron with gentle radial wobble + soft vertex shading). */
function buildSmokePuffGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const wobble = 1 + 0.07 * Math.sin(x * 5.1 + y * 3.7) * Math.cos(z * 4.3 - y * 2.9);
    pos.setXYZ(i, x * wobble, y * wobble * 0.9, z * wobble);
    const shade = 0.86 + 0.14 * Math.max(0, Math.min(1, y * 0.5 + 0.5));
    col[i * 3] = shade;
    col[i * 3 + 1] = shade;
    col[i * 3 + 2] = shade;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

const FIREFLY_VERT = [
  "attribute float aPhase;",
  "uniform float uTime;",
  "uniform float uNight;",
  "uniform float uScale;",
  "varying float vAlpha;",
  "void main() {",
  "  float t = uTime * 0.65 + aPhase * 6.28318;",
  "  vec3 p = position + vec3(sin(t * 1.15 + aPhase * 11.0) * 1.35, sin(t * 1.7 + aPhase * 7.0) * 0.55, cos(t * 0.95 + aPhase * 13.0) * 1.35);",
  "  vec4 mv = modelViewMatrix * vec4(p, 1.0);",
  "  float blinkRaw = clamp(0.5 + 0.5 * sin(uTime * (1.8 + fract(aPhase * 5.7) * 1.9) + aPhase * 31.4), 0.0, 1.0);",
  "  float blink = pow(max(blinkRaw, 0.0001), 2.2);",
  "  vAlpha = uNight * (0.2 + 0.8 * blink);",
  "  gl_PointSize = clamp((7.5 + 5.0 * blink) * uScale / max(18.0, -mv.z), 3.5, 13.0);",
  "  gl_Position = projectionMatrix * mv;",
  "}",
].join("\n");

const FIREFLY_FRAG = [
  "varying float vAlpha;",
  "void main() {",
  "  vec2 d = gl_PointCoord - 0.5;",
  "  float r = length(d) * 2.0;",
  "  float glow = smoothstep(1.0, 0.0, r);",
  "  float core = smoothstep(0.38, 0.0, r);",
  "  float a = (glow * 0.55 + core * 0.85) * vAlpha;",
  "  if (a < 0.015) discard;",
  "  vec3 col = mix(vec3(1.0, 0.78, 0.28), vec3(1.0, 0.96, 0.72), core);",
  "  gl_FragColor = vec4(col, a);",
  "}",
].join("\n");

export class AmbientLayer {
  readonly smoke: THREE.InstancedMesh;
  readonly birds: THREE.InstancedMesh;
  readonly balloons: THREE.InstancedMesh;
  readonly balloonGlows: THREE.InstancedMesh;
  readonly fireflies: THREE.Points;
  private readonly fireflyMat: THREE.ShaderMaterial;
  private readonly fireflyPos = new Float32Array(120 * 3);
  private readonly fireflyPhase = new Float32Array(120);
  private plan: AmbientPlan = { people: [], smoke: [], flocks: [], balloons: [], fireflies: [] };
  private readonly dummy = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private readonly white = new THREE.Color(0xffffff);
  private birdsShown = 1;
  /** Where the camera is: right in front of it no bird fills the picture. */
  readonly eye = new THREE.Vector3(0, 1e6, 0);
  private hiddenBalloon: number | null = null;
  private liveBalloons: AmbientBalloonInfo[] = [];
  private readonly tmpProj = new THREE.Vector3();

  constructor(scene: THREE.Scene, smokeCap = 160, birdCap = 48) {
    const smokeMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.46, depthWrite: false });
    this.smoke = new THREE.InstancedMesh(buildSmokePuffGeometry(), smokeMat, smokeCap);
    this.smoke.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(smokeCap * 3), 3);
    this.smoke.count = 0;
    this.smoke.frustumCulled = false;
    this.smoke.renderOrder = 4;
    const birdMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: true });
    this.birds = new THREE.InstancedMesh(birdGeometry(), birdMat, birdCap);
    this.birds.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(birdCap * 3), 3);
    this.birds.count = 0;
    this.birds.frustumCulled = false;
    const balloonMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76, metalness: 0.04 });
    this.balloons = new THREE.InstancedMesh(balloonGeometry(), balloonMat, 4);
    this.balloons.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(4 * 3), 3);
    this.balloons.count = 0;
    this.balloons.frustumCulled = false;
    this.balloons.castShadow = false;

    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd57a, transparent: true, opacity: 0.95, depthWrite: false });
    this.balloonGlows = new THREE.InstancedMesh(new THREE.SphereGeometry(0.95, 10, 8), glowMat, 4);
    this.balloonGlows.count = 0;
    this.balloonGlows.frustumCulled = false;

    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute("position", new THREE.BufferAttribute(this.fireflyPos, 3));
    ffGeo.setAttribute("aPhase", new THREE.BufferAttribute(this.fireflyPhase, 1));
    ffGeo.setDrawRange(0, 0);
    this.fireflyMat = new THREE.ShaderMaterial({
      vertexShader: FIREFLY_VERT,
      fragmentShader: FIREFLY_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uNight: { value: 0 },
        uScale: { value: 165 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.fireflies = new THREE.Points(ffGeo, this.fireflyMat);
    this.fireflies.frustumCulled = false;
    this.fireflies.renderOrder = 6;

    scene.add(this.smoke, this.birds, this.balloons, this.balloonGlows, this.fireflies);
  }

  setPlan(plan: AmbientPlan): void {
    this.plan = plan;
    const n = Math.min(120, plan.fireflies.length);
    for (let i = 0; i < n; i += 1) {
      const f = plan.fireflies[i]!;
      this.fireflyPos[i * 3] = f.x;
      this.fireflyPos[i * 3 + 1] = f.y;
      this.fireflyPos[i * 3 + 2] = f.z;
      this.fireflyPhase[i] = f.phase;
    }
    const geo = this.fireflies.geometry;
    (geo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (geo.getAttribute("aPhase") as THREE.BufferAttribute).needsUpdate = true;
    geo.setDrawRange(0, n);
  }

  get people(): readonly Lingerer[] {
    return this.plan.people;
  }

  /** `day` 0..1 (birds roost at night). */
  paint(time: number, day: number, smokeOn: boolean, birdsOn: boolean, rainy = false): void {
    let slot = 0;
    const cap = this.smoke.instanceMatrix.count;
    if (smokeOn) {
      for (const source of this.plan.smoke) {
        for (let k = 0; k < source.puffs && slot < cap; k += 1) {
          const t = (time * (0.16 / source.size) + source.phase + k / source.puffs) % 1;
          const rise = t * (4.2 + source.size * 3.4);
          // 0.158: soft, rounded studio smoke — billows gently instead of swelling into giant faceted crystals.
          const grow = (0.42 + t * 0.62) * source.size * (0.82 + 0.18 * Math.sin(k * 2.1 + source.phase * 6.0));
          const fade = t < 0.12 ? t / 0.12 : t > 0.62 ? Math.max(0.02, (1 - t) / 0.38) : 1;
          this.dummy.position.set(source.x + t * t * 3.2 + Math.sin(time * 0.8 + k) * 0.15, source.y + rise, source.z - t * 1.2);
          this.dummy.rotation.set(t * 2 + k, t * 3, 0);
          this.dummy.scale.setScalar(Math.max(0.01, grow * fade));
          this.dummy.updateMatrix();
          this.smoke.setMatrixAt(slot, this.dummy.matrix);
          this.tint.set(source.tint).lerp(this.white, t * 0.6);
          this.smoke.setColorAt(slot, this.tint);
          slot += 1;
        }
      }
    }
    finish(this.smoke, slot);

    let birds = 0;
    const birdCap = this.birds.instanceMatrix.count;
    if (birdsOn && day > 0.05) {
      for (const flock of this.plan.flocks) {
        const n = Math.max(1, Math.round(flock.birds * Math.min(1, day * 1.4)));
        for (let k = 0; k < n && birds < birdCap; k += 1) {
          const a = time * flock.speed + flock.phase + k * 0.42;
          const wobble = Math.sin(time * 0.7 + k * 1.3) * 3;
          const r = flock.radius + wobble + (k % 3) * 2.2;
          const x = flock.x + Math.cos(a) * r;
          const z = flock.z + Math.sin(a) * r;
          const y = flock.y + Math.sin(time * 0.9 + k) * 1.6 + (k % 2) * 1.2;
          const heading = Math.atan2(-Math.sin(a) * Math.sign(flock.speed), Math.cos(a) * Math.sign(flock.speed));
          // Alternate active wingbeats with smooth coastal gliding
          const glideCycle = Math.sin(time * 0.85 + k * 2.1 + flock.phase);
          const flapAmp = glideCycle > 0.25 ? 0.22 : 1.0;
          const flap = Math.sin(time * (flock.gull ? 6.2 : 9.5) + k * 1.7) * flapAmp + (glideCycle > 0.25 ? 0.28 : 0.1);
          const s = (flock.gull ? 1.28 : 0.88) * Math.min(1, Math.max(0, (this.eye.distanceTo(this.dummy.position.set(x, y, z)) - 16) / 24));
          if (s <= 0) continue;
          const bank = (flock.speed > 0 ? -0.22 : 0.22) + Math.sin(time * 0.9 + k) * 0.08;
          this.dummy.position.set(x, y, z);
          this.dummy.rotation.set(0, heading, bank);
          this.dummy.scale.set(s, flap * 1.55 * s, s);
          this.dummy.updateMatrix();
          this.birds.setMatrixAt(birds, this.dummy.matrix);
          this.tint.set(flock.gull ? 0xfaf7f0 : 0x3a3640);
          this.birds.setColorAt(birds, this.tint);
          birds += 1;
        }
      }
    }
    finish(this.birds, birds);
    this.birdsShown = birds;

    // 0.156 + 0.183: Drifting studio hot-air balloons (clickable for first-person flight!)
    let bCount = 0;
    let gCount = 0;
    const nightAmt = 1 - day;
    this.liveBalloons.length = 0;
    if (birdsOn && this.plan.balloons.length > 0) {
      for (let i = 0; i < this.plan.balloons.length && bCount < 4; i += 1) {
        if (this.hiddenBalloon === i) continue;
        const b = this.plan.balloons[i]!;
        const a = time * b.speed + b.phase;
        const x = b.x + Math.cos(a) * b.radius;
        const z = b.z + Math.sin(a) * b.radius;
        const bob = Math.sin(time * 0.45 + b.phase * 2.3) * (rainy ? 1.0 : 1.8);
        const y = b.y + bob;
        this.liveBalloons.push({ index: i, x, y, z, color: b.color, scale: b.scale });
        const swayX = Math.sin(time * 0.55 + b.phase) * 0.045;
        const swayZ = Math.cos(time * 0.48 + b.phase * 1.4) * 0.045;
        this.dummy.position.set(x, y, z);
        this.dummy.rotation.set(swayX, a * 0.35, swayZ);
        this.dummy.scale.setScalar(b.scale);
        this.dummy.updateMatrix();
        this.balloons.setMatrixAt(bCount, this.dummy.matrix);
        this.tint.setHex(b.color);
        this.balloons.setColorAt(bCount, this.tint);
        bCount += 1;

        if (nightAmt > 0.12) {
          const pulse = 0.55 + 0.45 * Math.sin(time * 3.1 + b.phase * 5.0);
          const gs = b.scale * (0.75 + 0.45 * pulse) * Math.min(1, (nightAmt - 0.12) * 2.2);
          this.dummy.position.set(x, y + 2.35 * b.scale, z);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.setScalar(gs);
          this.dummy.updateMatrix();
          this.balloonGlows.setMatrixAt(gCount, this.dummy.matrix);
          gCount += 1;
        }
      }
    }
    finish(this.balloons, bCount);
    finish(this.balloonGlows, gCount);

    // 0.156: Dusk & night meadow fireflies (100% GPU animated, zero CPU loops)
    const ffNight = rainy ? 0 : Math.max(0, Math.min(1, nightAmt * 1.65 - 0.05));
    this.fireflyMat.uniforms.uTime.value = time;
    this.fireflyMat.uniforms.uNight.value = ffNight;
    this.fireflies.visible = ffNight > 0.01 && this.plan.fireflies.length > 0;
  }

  setHiddenBalloon(index: number | null): void {
    this.hiddenBalloon = index;
  }

  getBalloons(): readonly AmbientBalloonInfo[] {
    return this.liveBalloons;
  }

  /** 0.183: Screen-space hit test against floating hot-air balloons (generous 56px touch / 40px mouse radius). */
  pickBalloon(
    camera: THREE.Camera,
    canvas: HTMLCanvasElement,
    clientX: number,
    clientY: number,
    isTouch: boolean,
  ): AmbientBalloonInfo | null {
    if (this.liveBalloons.length === 0) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const maxPx = isTouch ? 56 : 40;
    let best: AmbientBalloonInfo | null = null;
    let bestD = maxPx;
    for (const b of this.liveBalloons) {
      // Test both envelope center (+3.8*scale) and basket (+0.6*scale) so tapping anywhere on the balloon hits
      for (const yOff of [3.8 * b.scale, 1.2 * b.scale]) {
        this.tmpProj.set(b.x, b.y + yOff, b.z).project(camera);
        if (this.tmpProj.z < -1 || this.tmpProj.z > 1) continue;
        const sx = rect.left + (this.tmpProj.x * 0.5 + 0.5) * rect.width;
        const sy = rect.top + (-this.tmpProj.y * 0.5 + 0.5) * rect.height;
        const d = Math.hypot(sx - clientX, sy - clientY);
        if (d < bestD) {
          bestD = d;
          best = b;
        }
      }
    }
    return best;
  }

  stats(): { smoke: number; birds: number; people: number } {
    return { smoke: this.smoke.count, birds: this.birdsShown, people: this.plan.people.length };
  }

  dispose(): void {
    this.smoke.geometry.dispose();
    (this.smoke.material as THREE.Material).dispose();
    this.birds.geometry.dispose();
    (this.birds.material as THREE.Material).dispose();
    this.balloons.geometry.dispose();
    (this.balloons.material as THREE.Material).dispose();
    this.balloonGlows.geometry.dispose();
    (this.balloonGlows.material as THREE.Material).dispose();
    this.fireflies.geometry.dispose();
    this.fireflyMat.dispose();
  }
}

function finish(mesh: THREE.InstancedMesh, count: number): void {
  finishInstances(mesh, count);
}
