/**
 * Designs for the boards and the bike, one per rank of the sport goals (see sportGoals.ts).
 * The first one is what a board looks like anyway; the others are painted once and put on the same model.
 */
import * as THREE from "three";

export interface BoardStyle {
  name: string;
  /** Paint of the bike; the boards wear the picture. */
  bike: number;
  paint: ((g: CanvasRenderingContext2D) => void) | null;
}

const W = 128;
const H = 512;
const CREAM = "#f6ebd9";
const RED = "#d9482c";
const YELLOW = "#f5b83a";
const TEAL = "#2f9c9c";
const PLUM = "#3d2f3b";

function sunrise(g: CanvasRenderingContext2D): void {
  g.fillStyle = CREAM;
  g.fillRect(0, 0, W, H);
  const [x, y] = [64, 344];
  for (let k = 0; k < 18; k += 1) {
    const a = (k / 18) * Math.PI * 2 + 0.09;
    g.fillStyle = k % 2 ? YELLOW : RED;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * 600, y + Math.sin(a) * 600);
    g.lineTo(x + Math.cos(a + 0.2) * 600, y + Math.sin(a + 0.2) * 600);
    g.fill();
  }
  // The sun sinks into the sea
  for (const [r, color] of [[50, CREAM], [40, RED]] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  for (const [top, color] of [[360, CREAM], [368, TEAL], [410, "#1f6f78"], [452, PLUM]] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, H);
    for (let px = 0; px <= W; px += 4) g.lineTo(px, top + Math.sin(px * 0.098 + top) * 9);
    g.lineTo(W, H);
    g.fill();
  }
}

function flames(g: CanvasRenderingContext2D): void {
  g.fillStyle = PLUM;
  g.fillRect(0, 0, W, H);
  // Tongues from the nose towards the tail, every layer a bit shorter
  for (const [color, len] of [[RED, 1], ["#ee7f2d", 0.8], [YELLOW, 0.6], [CREAM, 0.34]] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-4, -4);
    let x = -4;
    const tips = [250, 400, 300, 440, 270];
    const step = (W + 8) / tips.length;
    for (const tip of tips) {
      const [a, b] = [x, x + step];
      const low = 150 * len;
      g.bezierCurveTo(a - 5, low + 60 * len, a + step * 0.75, tip * len * 0.7, a + step * 0.42, tip * len);
      g.bezierCurveTo(b + 6, tip * len * 0.72, b + 1, low + 40 * len, b, low);
      x = b;
    }
    g.lineTo(W + 4, -4);
    g.fill();
  }
  g.fillStyle = YELLOW;
  for (const y of [466, 482]) g.fillRect(16, y, 96, 6);
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.beginPath();
  for (let k = 0; k < 10; k += 1) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const d = k % 2 ? r * 0.44 : r;
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.fill();
}

function legend(g: CanvasRenderingContext2D): void {
  g.fillStyle = "#e3a62c";
  g.fillRect(0, 0, W, H);
  // Harlequin in two golds, a dark band with the star in the middle
  g.fillStyle = "#f7d061";
  for (let y = 0; y < 9; y += 1) {
    for (let x = 0; x < 3; x += 1) {
      const [cx, cy] = [x * 64, y * 64];
      g.beginPath();
      [[0, -32], [32, 0], [0, 32], [-32, 0]].forEach(([dx, dy]) => g.lineTo(cx + dx!, cy + dy!));
      g.fill();
    }
  }
  g.fillStyle = PLUM;
  g.fillRect(0, 186, W, 140);
  g.fillStyle = CREAM;
  g.fillRect(0, 194, W, 4);
  g.fillRect(0, 314, W, 4);
  g.fillStyle = "#f7d061";
  star(g, 64, 260, 46);
  g.fillStyle = RED;
  star(g, 64, 260, 22);
  g.fillStyle = PLUM;
  for (const y of [70, 118, 394, 442]) star(g, 64, y, 15);
}

/** Index = rank that unlocks it: Neuling, Könner, Profi, Legende. */
export const BOARD_STYLES: readonly BoardStyle[] = [
  { name: "Standard", bike: 0xd94b26, paint: null },
  { name: "Sonnenaufgang", bike: 0x2f9c9c, paint: sunrise },
  { name: "Flammen", bike: 0x6a4a78, paint: flames },
  { name: "Goldstern", bike: 0xe3a62c, paint: legend },
];

const canvases = new Map<number, HTMLCanvasElement>();
const sheets = new Map<number, THREE.CanvasTexture>();

/** The painted board, also the picture on its button. */
export function styleCanvas(index: number): HTMLCanvasElement | null {
  const paint = BOARD_STYLES[index]?.paint;
  if (!paint) return null;
  let canvas = canvases.get(index);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext("2d");
    if (!g) return null;
    paint(g);
    canvases.set(index, canvas);
  }
  return canvas;
}

function sheetOf(index: number): THREE.CanvasTexture | null {
  const known = sheets.get(index);
  if (known) return known;
  const canvas = styleCanvas(index);
  if (!canvas) return null;
  const sheet = new THREE.CanvasTexture(canvas);
  sheet.colorSpace = THREE.SRGBColorSpace;
  sheet.anisotropy = 4;
  sheets.set(index, sheet);
  return sheet;
}

interface Own {
  map: THREE.Texture | null;
  color: number;
}

/** Puts a design on the model. Meshes marked `sheet` carry the picture, those marked `plain` belong to the first look only. */
export function wearBoard(root: THREE.Object3D, index: number): void {
  const map = sheetOf(index);
  root.traverse((node) => {
    if (node.userData.plain) node.visible = map === null;
    if (!node.userData.sheet) return;
    const mesh = node as THREE.Mesh;
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    const own = (mesh.userData.own ??= { map: mat.map, color: mat.color.getHex() }) as Own;
    if ((mat.map === null) !== (map === null)) mat.needsUpdate = true;
    mat.map = map ?? own.map;
    mat.color.setHex(map ? 0xffffff : own.color);
  });
}

/** Paints everything in the first colour of the bike (and its dark shade) in the new one. */
export function wearBike(root: THREE.Object3D, own: number, index: number): void {
  const from = new THREE.Color(own);
  const dark = new THREE.Color(new THREE.Color(own).multiplyScalar(0.62).getHex());
  const to = index === 0 ? from : new THREE.Color(BOARD_STYLES[index]!.bike);
  const toDark = new THREE.Color(new THREE.Color(to).multiplyScalar(0.62).getHex());
  const near = (c: THREE.Color, r: number, g: number, b: number): boolean => Math.abs(c.r - r) + Math.abs(c.g - g) + Math.abs(c.b - b) < 0.004;
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (mat.color && !mat.vertexColors && (mesh.userData.accent ??= near(from, mat.color.r, mat.color.g, mat.color.b))) mat.color.copy(to);
    const color = mesh.geometry.getAttribute("color") as THREE.BufferAttribute | undefined;
    if (!color) return;
    // Which corners carry the paint is looked up once
    const paint = (mesh.geometry.userData.paint ??= Array.from({ length: color.count }, (_, i) => i).flatMap((i) => (near(from, color.getX(i), color.getY(i), color.getZ(i)) ? [[i, 0]] : near(dark, color.getX(i), color.getY(i), color.getZ(i)) ? [[i, 1]] : []))) as [number, number][];
    if (paint.length === 0) return;
    for (const [i, shade] of paint) {
      const c = shade ? toDark : to;
      color.setXYZ(i, c.r, c.g, c.b);
    }
    color.needsUpdate = true;
  });
}
