/** The islands of other players on the horizon: their real shape, woods and town, as one coarse model. Built once, then only drawn. */
import * as THREE from "three";
import { ISLE_GRID, isleHeight, type IsleOutline } from "../../../shared/src/farIsle.ts";
import { disposeObject3D } from "./dispose3d.ts";

/** Open water between the two shores. */
const GAP = 900;
/** Half the width an island may have at most, so none reaches the edge of the sea. */
const HALF = 470;
const SEA_Y = -0.35;
const GROUND: Record<string, Record<string, number>> = {
  temperate: { s: 0xead6a0, g: 0x7fae54, f: 0x4c8a42 }, alpine: { s: 0xc2b89e, g: 0x7ba65a, f: 0x3a6c4a }, tropical: { s: 0xf5e2b2, g: 0x74b552, f: 0x35904a },
  arid: { s: 0xe8cea0, g: 0xd0a868, f: 0x95a052 }, archipelago: { s: 0xf2e1b2, g: 0x84b45a, f: 0x4a8c48 },
};
const ROCK = 0x9c9690;
const WALLS = [0xf3e9d2, 0xe8c79a, 0xd98b6a, 0xbfd0d6, 0xf0d9a0];
const ROOFS = [0xc8553d, 0x8a5a44, 0x5f7382, 0xb0443a];

const dice = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export interface FarIsle { code: string; name: string; outline: IsleOutline }

export class FarIsles {
  readonly group = new THREE.Group();
  private readonly land = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
  private readonly town = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
  private readonly signs: THREE.Sprite[] = [];

  constructor(private readonly sign: (name: string) => THREE.Sprite) {
    this.group.name = "far-isles";
  }

  /** `half`: from the middle of the own map to its edge, in metres. */
  show(isles: readonly FarIsle[], half: number): void {
    this.clear();
    isles.slice(0, 3).forEach(({ name, outline }, n) => {
      const scale = Math.min(1, HALF / (outline.size * 5));
      const reach = outline.size * 5 * scale;
      const far = half + reach + GAP;
      const a = 0.75 + n * ((Math.PI * 2) / 3) + (dice(outline.top + outline.size + n) - 0.5) * 0.5;
      const isle = this.build(outline, scale);
      isle.position.set(Math.sin(a) * far, SEA_Y, Math.cos(a) * far);
      isle.rotation.y = a;
      const sign = this.sign(name);
      sign.scale.set(sign.userData.ratio * 54, 54, 1);
      sign.position.set(isle.position.x, outline.top * scale + 62, isle.position.z);
      sign.material.opacity = 0.9;
      // Hills and houses in front cover it
      sign.material.depthTest = true;
      sign.material.fog = false;
      this.signs.push(sign);
      this.group.add(isle, sign);
    });
  }

  clear(): void {
    for (const sign of this.signs) sign.material.map?.dispose();
    this.signs.length = 0;
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      disposeObject3D(child, undefined, new Set<THREE.Material>([this.land, this.town]));
    }
  }

  /** In fog and storm nothing is to be seen out there; names only for somebody down at the shore. */
  update(hidden: boolean, horizon: THREE.Color, night: number, near: number, nameless: boolean): void {
    this.group.visible = !hidden && this.group.children.length > 0;
    if (!this.group.visible) return;
    // The air in between
    this.land.color.setScalar(0.72);
    this.town.color.setScalar(0.8);
    this.land.emissive.copy(horizon).multiplyScalar(0.07);
    this.town.emissive.copy(horizon).multiplyScalar(0.07 * (1 - night));
    // Lights are on over there as well
    this.town.emissive.r += 0.5 * night;
    this.town.emissive.g += 0.34 * night;
    this.town.emissive.b += 0.12 * night;
    const named = !nameless && near < 150;
    for (const sign of this.signs) sign.visible = named;
  }

  private build(isle: IsleOutline, scale: number): THREE.Group {
    const n = ISLE_GRID;
    const step = (isle.size * 10 * scale) / n;
    const edge = (isle.size * 10 * scale) / 2;
    const at = (x: number, y: number): string => (x < 0 || y < 0 || x >= n || y >= n ? "." : isle.ground[y * n + x]!);
    // Corners: the middle of the cells around, at the shore just under water
    const corner = (x: number, y: number): number => {
      let sum = 0;
      for (const [cx, cy] of [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]] as const) {
        if (at(cx, cy) === ".") return -2;
        sum += isleHeight(isle, cy * n + cx);
      }
      return Math.max(1.5, (sum / 4) * scale);
    };
    const tall = Array.from({ length: (n + 1) * (n + 1) }, (_, i) => corner(i % (n + 1), Math.floor(i / (n + 1))));
    // Shores are no stairs
    const shift = (i: number, salt: number): number => (dice(i * 3 + salt) - 0.5) * step * 0.55;
    const point = (x: number, y: number): [number, number, number] => {
      const i = y * (n + 1) + x;
      return [x * step - edge + shift(i, 1), tall[i]!, y * step - edge + shift(i, 2)];
    };
    const colors = GROUND[isle.biome] ?? GROUND.temperate!;
    const [pos, col, housePos, houseCol]: number[][] = [[], [], [], []];
    const c = new THREE.Color();
    const face = (into: number[], paint: number[], hex: number, shade: number, ...corners: [number, number, number][]): void => {
      c.setHex(hex).multiplyScalar(shade);
      for (const p of corners) {
        into.push(...p);
        paint.push(c.r, c.g, c.b);
      }
    };
    for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) {
      const kind = at(x, y);
      if (kind === ".") continue;
      const i = y * n + x;
      const [a, b, d, e] = [point(x, y), point(x + 1, y), point(x, y + 1), point(x + 1, y + 1)];
      const steep = (Math.max(a[1], b[1], d[1], e[1]) - Math.min(a[1], b[1], d[1], e[1])) / step > 1.1;
      const hex = kind === "w" ? 0xf4f6f8 : steep ? ROCK : colors[kind === "t" ? "g" : kind]!;
      // Sand only right at the water, otherwise a steep coast looks like a dune
      const shoreHex = new THREE.Color(hex).lerp(new THREE.Color(colors.s!), 0.3).getHex();
      const ground = (shade: number, ...corners: [number, number, number][]): void => {
        for (const p of corners) face(pos!, col!, p[1] < 0 ? shoreHex : hex, shade, p);
      };
      ground(0.94 + dice(i) * 0.12, a, d, b);
      ground(0.94 + dice(i + 0.5) * 0.12, b, d, e);
      if (kind !== "t") continue;
      for (let k = 0; k < 4; k += 1) {
        const r = i * 7 + k;
        const [w, h] = [step * (0.13 + dice(r) * 0.1), (5 + dice(r + 0.3) ** 3 * 34) * Math.max(0.6, scale)];
        const cx = a[0] + step * (0.25 + (k % 2) * 0.48);
        const cz = a[2] + step * (0.25 + (k >> 1) * 0.48);
        const y0 = (a[1] + b[1] + d[1] + e[1]) / 4 - 3;
        const y1 = Math.max(0, y0 + 3) + h;
        const wall = WALLS[Math.floor(dice(r + 0.6) * WALLS.length)]!;
        const [l, m, f, g] = [cx - w, cx + w, cz - w, cz + w];
        const side = (px: number, pz: number, qx: number, qz: number): void => {
          face(housePos!, houseCol!, wall, 1, [px, y0, pz], [qx, y0, qz], [px, y1, pz]);
          face(housePos!, houseCol!, wall, 1, [qx, y0, qz], [qx, y1, qz], [px, y1, pz]);
        };
        side(l, g, m, g);
        side(m, f, l, f);
        side(m, g, m, f);
        side(l, f, l, g);
        const roof = ROOFS[Math.floor(dice(r + 0.9) * ROOFS.length)]!;
        face(housePos!, houseCol!, roof, 1, [l, y1, f], [l, y1, g], [m, y1, f]);
        face(housePos!, houseCol!, roof, 1, [m, y1, f], [l, y1, g], [m, y1, g]);
      }
    }
    const out = new THREE.Group();
    for (const [points, paint, material] of [[pos!, col!, this.land], [housePos!, houseCol!, this.town]] as const) {
      if (!points.length) continue;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(paint, 3));
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.matrixAutoUpdate = false;
      out.add(mesh);
    }
    return out;
  }
}
