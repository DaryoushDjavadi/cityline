/**
 * Floodlight beside the ski runs: masts, the lit snow under them and a glow at every lamp.
 * No real lights: the snow gets a second, brightening skin that is measured once when something is built.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { localSnowDepthMeters, pisteDownYaw, pisteNear, pistePoint, sampleLiveTerrainHeight, snowVisualLiftAt, type CityState, type SkiRunRoute, type SnowCannonSpray } from "../../../shared/src/index.ts";
import { box, compose, type Part } from "./models.ts";
import { STYLE } from "./modelStyle.ts";
import { cellTaken } from "./skiLiftModels.ts";
import { PISTE_HALF } from "./skiShapes.ts";
import { softDotTexture } from "./softDot.ts";

const MAST = 9;
const STEP = 3;
const COLS = 15;
const HALF = PISTE_HALF + 8;
/** Per stage: distance of the masts, reach and strength of a lamp. */
const STAGES = [
  { gap: 27, reach: 19, power: 0.62 },
  { gap: 17, reach: 20, power: 0.8 },
  { gap: 14, reach: 17, power: 0.95 },
] as const;
const WHITE = new THREE.Color(0xffd894);
const SHOW = [0xffd894, 0xff4470, 0xffd894, 0x22d8c0, 0xffd894, 0xff9010].map((c) => new THREE.Color(c));

interface Lamp { along: number; x: number; z: number; y: number; headX: number; headY: number; headZ: number; color: THREE.Color }

function mastParts(): Part[] {
  const parts: Part[] = [
    { shape: "cyl", x: 0, y: 0.1, z: 0, sx: 0.42, sy: 1, sz: 0.42, color: STYLE.cream },
    { shape: "cyl", x: 0, y: MAST / 2, z: 0, sx: 0.15, sy: MAST, sz: 0.15, color: STYLE.plum },
    box(0, MAST, 0.35, 2.3, 0.16, 0.16, STYLE.plum), box(0, MAST - 0.7, 0.2, 0.14, 0.14, 0.7, STYLE.plum),
  ];
  for (const x of [-0.75, 0, 0.75]) parts.push(box(x, MAST - 0.05, 0.62, 0.62, 0.46, 0.34, STYLE.brick, { rx: 0.55 }), box(x, MAST - 0.15, 0.8, 0.5, 0.34, 0.06, STYLE.white, { rx: 0.55 }));
  return parts;
}

export class PisteLights {
  readonly group = new THREE.Group();
  private readonly solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  /** Brightens what is already drawn (snow × (1 + light)), so tracks and slopes stay visible in the light. */
  private readonly shine = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  private readonly halo = new THREE.PointsMaterial({ size: 5, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  private readonly glow = new THREE.Group();
  private mast: THREE.BufferGeometry | null = null;

  constructor() {
    this.group.add(this.glow);
    this.glow.visible = false;
  }

  build(city: CityState, runs: readonly { route: SkiRunRoute; stage: number }[], sprays: readonly SnowCannonSpray[]): void {
    this.clear();
    const lamps: Lamp[] = [];
    const skins: THREE.BufferGeometry[] = [];
    for (const { route, stage } of runs) {
      if (stage < 1 || route.path.length < 40) continue;
      const own = this.lampsOf(city, route, stage, runs.map((run) => run.route));
      lamps.push(...own);
      const skin = this.skin(city, route, own, STAGES[stage - 1]!, sprays);
      if (skin) skins.push(skin);
    }
    if (lamps.length === 0) return;
    this.mast ??= compose(mastParts());
    const masts = new THREE.InstancedMesh(this.mast, this.solid, lamps.length);
    const o = new THREE.Object3D();
    const dots = new Float32Array(lamps.length * 3);
    const tints = new Float32Array(lamps.length * 3);
    lamps.forEach((lamp, i) => {
      o.position.set(lamp.x, lamp.y, lamp.z);
      o.rotation.y = Math.atan2(lamp.headX - lamp.x, lamp.headZ - lamp.z);
      o.updateMatrix();
      masts.setMatrixAt(i, o.matrix);
      dots.set([lamp.headX, lamp.headY, lamp.headZ], i * 3);
      lamp.color.toArray(tints, i * 3);
    });
    masts.castShadow = true;
    masts.computeBoundingSphere();
    this.group.add(masts);
    if (skins.length > 0) {
      const mesh = new THREE.Mesh(mergeGeometries(skins), this.shine);
      for (const skin of skins) skin.dispose();
      mesh.renderOrder = 2;
      this.glow.add(mesh);
    }
    const points = new THREE.BufferGeometry();
    points.setAttribute("position", new THREE.BufferAttribute(dots, 3));
    points.setAttribute("color", new THREE.BufferAttribute(tints, 3));
    this.halo.map ??= softDotTexture();
    this.glow.add(new THREE.Points(points, this.halo));
  }

  private lampsOf(city: CityState, route: SkiRunRoute, stage: number, all: readonly SkiRunRoute[]): Lamp[] {
    const { gap } = STAGES[stage - 1]!;
    const count = Math.max(2, Math.round((route.path.length - 14) / gap) + 1);
    const lamps: Lamp[] = [];
    for (let i = 0; i < count; i += 1) {
      const wish = 7 + ((route.path.length - 14) * i) / (count - 1);
      // A house, road or snow cannon in the way: the mast moves on a little
      const spots = [0, 4, -4, 8, -8].flatMap((d) => (i % 2 ? [-1, 1] : [1, -1]).map((way) => ({ along: wish + d, side: way * (PISTE_HALF + 2) })));
      const spot = spots.find(({ along, side }) => {
        if (along < 2 || along > route.path.length - 2) return false;
        const at = pistePoint(route, along, side);
        // Not under the ropes of the lift
        const dx = at.x - route.valley.x;
        const dz = at.z - route.valley.z;
        const up = dx * Math.sin(route.upYaw) + dz * Math.cos(route.upYaw);
        if (up > -6 && up < route.length + 6 && Math.abs(dx * Math.cos(route.upYaw) - dz * Math.sin(route.upYaw)) < 9) return false;
        return !cellTaken(city, at.x, at.z) && all.every((other) => pisteNear(other, at.x, at.z).dist > PISTE_HALF + 1);
      });
      if (!spot) continue;
      const { along, side } = spot;
      const { x, z } = pistePoint(route, along, side);
      const y = sampleLiveTerrainHeight(city, x, z);
      const yaw = pisteDownYaw(route, along);
      const way = Math.sign(side);
      // From the mast towards the middle of the run
      const turn = Math.atan2(Math.cos(yaw) * way, -Math.sin(yaw) * way);
      lamps.push({ along, x, y, z, headX: x + Math.sin(turn) * 0.9, headY: y + MAST - 0.15, headZ: z + Math.cos(turn) * 0.9, color: stage === 3 ? SHOW[i % SHOW.length]! : WHITE });
    }
    return lamps.sort((a, b) => a.along - b.along);
  }

  /** Strip over the run and its edges; every corner carries the light that falls on it. */
  private skin(city: CityState, route: SkiRunRoute, lamps: readonly Lamp[], { reach, power }: { reach: number; power: number }, sprays: readonly SnowCannonSpray[]): THREE.BufferGeometry | null {
    const rows = Math.ceil((route.path.length + 12) / STEP) + 1;
    const pos = new Float32Array(rows * COLS * 3);
    const color = new Float32Array(rows * COLS * 3);
    const index: number[] = [];
    let first = 0;
    for (let r = 0; r < rows; r += 1) {
      const along = r * STEP - 6;
      while (first < lamps.length && lamps[first]!.along < along - reach * 2) first += 1;
      for (let c = 0; c < COLS; c += 1) {
        const side = (c / (COLS - 1) - 0.5) * 2 * HALF;
        const { x, z } = pistePoint(route, along, side);
        const ground = sampleLiveTerrainHeight(city, x, z);
        const i = r * COLS + c;
        const white = Math.min(1, localSnowDepthMeters(city, x, z, ground, sprays) / 0.3);
        pos.set([x, ground + snowVisualLiftAt(city, x, z, sprays) + 0.12, z], i * 3);
        const rim = Math.min(1, (1 - Math.abs(side) / HALF) * 3.2) * Math.min(1, r / 3, (rows - 1 - r) / 3);
        let red = 0;
        let green = 0;
        let blue = 0;
        for (let k = first; k < lamps.length && lamps[k]!.along < along + reach * 2; k += 1) {
          const lamp = lamps[k]!;
          // The lamps aim at the middle of the run, a few metres from the mast
          const aimX = lamp.x + ((lamp.headX - lamp.x) / 0.9) * 7;
          const aimZ = lamp.z + ((lamp.headZ - lamp.z) / 0.9) * 7;
          const near = 1 - ((x - aimX) ** 2 + (z - aimZ) ** 2) / (reach * reach);
          if (near <= 0) continue;
          const light = near * near * power * rim * (0.35 + 0.65 * white);
          red += lamp.color.r * light;
          green += lamp.color.g * light;
          blue += lamp.color.b * light;
        }
        // Many lamps in one place do not burn the snow out
        const much = Math.max(1, Math.max(red, green, blue) / 0.85);
        color.set([red / much, green / much, blue / much], i * 3);
        if (r < rows - 1 && c < COLS - 1) index.push(i, i + COLS, i + 1, i + 1, i + COLS, i + COLS + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(color, 3));
    geo.setIndex(index);
    return geo;
  }

  /** `night` 0…1: by day only the masts are drawn. */
  update(night: number): void {
    const on = Math.max(0, Math.min(1, (night - 0.15) / 0.5));
    this.glow.visible = on > 0 && this.glow.children.length > 0;
    this.shine.color.setScalar(on);
    this.halo.opacity = on * 0.9;
  }

  private clear(): void {
    for (const child of [...this.group.children]) {
      if (child === this.glow) continue;
      this.group.remove(child);
      (child as THREE.InstancedMesh).dispose();
    }
    for (const child of this.glow.children) (child as THREE.Mesh).geometry.dispose();
    this.glow.clear();
  }

  dispose(): void {
    this.clear();
    this.mast?.dispose();
    this.solid.dispose();
    this.shine.dispose();
    this.halo.dispose();
  }
}
