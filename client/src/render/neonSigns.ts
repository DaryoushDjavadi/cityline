/** Neon signs that stick out from the shops: dark boards with glowing letters, one draw call for the whole town. */
import * as THREE from "three";
import { POWER_BIT, Zone, type CityState } from "../../../shared/src/index.ts";
import { facadeOf } from "./callLayer.ts";

const WORDS = ["KINO", "CAFÉ", "EIS", "DISCO", "BAR", "MODE", "PIZZA", "BLUMEN"] as const;
const COLORS = ["#ff5fa2", "#43e0d0", "#ffd24a", "#c48bff", "#ff6a4a", "#7fd6ff", "#ff9a3d", "#8ff0a0"] as const;
const [W, H] = [96, 288];
const MOST = 320;

export interface NeonSpot { cell: number; word: number; x: number; y: number; z: number; /** Out of the wall. */ nx: number; nz: number; size: number }

/** Two of three shops have one. */
export function neonSpots(city: CityState): NeonSpot[] {
  const out: NeonSpot[] = [];
  for (let cell = 0; cell < city.zones.length && out.length < MOST; cell += 1) {
    if (city.zones[cell] !== Zone.Commercial || city.levels[cell]! <= 0 || city.services[cell] !== 0 || (city.utility[cell]! & POWER_BIT) === 0) continue;
    const pick = (cell * 7919) % 97;
    if (pick % 3 === 2) continue;
    const face = facadeOf(city, cell);
    const side = pick % 2 ? 0.78 : -0.78;
    const size = face.high < 5 ? 0.72 : 1;
    out.push({ cell, word: pick % WORDS.length, x: face.x - face.nz * side * face.wide * 0.5, y: face.y + Math.min(face.high * 0.62, 5.4), z: face.z + face.nx * side * face.wide * 0.5, nx: face.nx, nz: face.nz, size });
  }
  return out;
}

function paintWords(g: CanvasRenderingContext2D): void {
  g.clearRect(0, 0, W * WORDS.length, H);
  WORDS.forEach((word, n) => {
    const x = n * W;
    g.fillStyle = "#3a2f3b";
    g.fillRect(x, 0, W, H);
    g.strokeStyle = COLORS[(n + 3) % COLORS.length]!;
    g.lineWidth = 5;
    g.strokeRect(x + 9, 9, W - 18, H - 18);
    g.fillStyle = COLORS[n]!;
    const step = Math.min(66, (H - 40) / word.length);
    g.font = `400 ${Math.min(58, step * 1.04)}px "CL Sign", "Arial Black", sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    [...word].forEach((letter, i) => g.fillText(letter, x + W / 2, H / 2 + (i - (word.length - 1) / 2) * step + 3));
  });
}

export class NeonSigns {
  readonly group = new THREE.Group();
  private readonly material = new THREE.MeshBasicMaterial({ toneMapped: false });
  private mesh: THREE.Mesh | null = null;
  private map: THREE.CanvasTexture | null = null;

  build(city: CityState): void {
    this.mesh?.geometry.dispose();
    this.group.clear();
    this.mesh = null;
    const spots = neonSpots(city);
    if (spots.length === 0) return;
    this.material.map = this.texture();
    const pos: number[] = [];
    const uv: number[] = [];
    const quad = (a: number[], b: number[], c: number[], d: number[], u0: number, v0: number, u1: number, v1: number): void => {
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    };
    for (const { x, y, z, nx, nz, word, size } of spots) {
      const [near, far, tall, thick] = [-0.3, 1.25 * size, 3.6 * size, 0.11];
      // Along the sign it goes out of the wall (n), its faces look along the street (s)
      const [sx, sz] = [-nz, nx];
      const at = (n: number, up: number, s: number): number[] => [x + nx * n + sx * s, y + up - tall / 2, z + nz * n + sz * s];
      const [u0, u1] = [word / WORDS.length, (word + 1) / WORDS.length];
      quad(at(far, 0, thick), at(near, 0, thick), at(near, tall, thick), at(far, tall, thick), u0, 0, u1, 1);
      quad(at(near, 0, -thick), at(far, 0, -thick), at(far, tall, -thick), at(near, tall, -thick), u0, 0, u1, 1);
      // Narrow sides from the dark edge of the picture
      const [e0, e1] = [u0 + 0.002, u0 + 0.004];
      quad(at(far, 0, -thick), at(far, 0, thick), at(far, tall, thick), at(far, tall, -thick), e0, 0.01, e1, 0.02);
      quad(at(near, tall, thick), at(near, tall, -thick), at(far, tall, -thick), at(far, tall, thick), e0, 0.01, e1, 0.02);
      quad(at(near, 0, -thick), at(near, 0, thick), at(far, 0, thick), at(far, 0, -thick), e0, 0.01, e1, 0.02);
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    shape.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    shape.computeBoundingSphere();
    this.mesh = new THREE.Mesh(shape, this.material);
    this.mesh.matrixAutoUpdate = false;
    this.group.add(this.mesh);
  }

  /** 0 by day, 1 at night. */
  setNight(night: number): void {
    this.material.color.setScalar(0.8 + night * 0.75);
  }

  private texture(): THREE.CanvasTexture {
    if (this.map) return this.map;
    const canvas = document.createElement("canvas");
    canvas.width = W * WORDS.length;
    canvas.height = H;
    const g = canvas.getContext("2d")!;
    paintWords(g);
    const map = this.map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    // The sign font may arrive after the first town
    void document.fonts?.load('400 40px "CL Sign"').then(() => { paintWords(g); map.needsUpdate = true; });
    return map;
  }

  dispose(): void {
    this.mesh?.geometry.dispose();
    this.map?.dispose();
    this.material.dispose();
  }
}
