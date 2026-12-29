/**
 * Designs for the boards and the bike, one per rank of the sport goals (see sportGoals.ts).
 * The first one is what a board looks like anyway; the others are painted once and put on the same model.
 */
import * as THREE from "three";
import { OWN_BOARD } from "../../../shared/src/art.ts";
import { SHOP_BOARDS } from "../../../shared/src/wallet.ts";
import { artTexture, artTint, myArt } from "../render/artTextures.ts";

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

function background(g: CanvasRenderingContext2D, color: string): void {
  g.fillStyle = color;
  g.fillRect(0, 0, W, H);
}

/** One big curling wave with foam fingers. */
function wave(g: CanvasRenderingContext2D): void {
  background(g, "#f2dcae");
  g.fillStyle = RED;
  g.beginPath();
  g.arc(84, 96, 30, 0, Math.PI * 2);
  g.fill();
  for (const [shift, color] of [[0, "#1f5f78"], [34, TEAL], [66, "#7cc3bd"]] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-6, H);
    g.lineTo(-6, 220 + shift);
    g.bezierCurveTo(10, 130 + shift, 96, 130 + shift, 112, 220 + shift);
    g.bezierCurveTo(118, 262 + shift, 84, 270 + shift, 74, 244 + shift);
    g.bezierCurveTo(60, 330 + shift, 90, 400, 134, 420);
    g.lineTo(134, H);
    g.fill();
  }
  g.fillStyle = CREAM;
  for (let k = 0; k < 15; k += 1) {
    const a = Math.PI * (1.02 + (k / 14) * 1.16);
    g.beginPath();
    g.arc(58 + Math.cos(a) * 60, 214 + Math.sin(a) * 66, 7 + (k % 3) * 3, 0, Math.PI * 2);
    g.fill();
  }
}

function checks(g: CanvasRenderingContext2D): void {
  background(g, CREAM);
  g.fillStyle = PLUM;
  for (let y = 0; y < 16; y += 1) for (let x = 0; x < 4; x += 1) if ((x + y) % 2) g.fillRect(x * 32, y * 32, 32, 32);
  g.fillStyle = RED;
  g.fillRect(0, 224, W, 64);
  g.fillStyle = CREAM;
  for (const x of [32, 64, 96]) star(g, x, 256, 13);
}

function palms(g: CanvasRenderingContext2D): void {
  background(g, "#f29a4c");
  for (const [y, h, color] of [[0, 90, "#5b4c78"], [90, 70, "#b0566c"], [160, 60, "#e8652d"], [330, 60, "#1f7f8c"], [390, 122, "#f2dcae"]] as const) {
    g.fillStyle = color;
    g.fillRect(0, y, W, h);
  }
  g.fillStyle = YELLOW;
  g.beginPath();
  g.arc(70, 330, 44, Math.PI, 0);
  g.fill();
  g.strokeStyle = g.fillStyle = PLUM;
  g.lineCap = "round";
  for (const [x, foot, top, lean] of [[34, 440, 178, 18], [96, 470, 262, -14]] as const) {
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(x, foot);
    g.quadraticCurveTo(x - lean * 0.6, (foot + top) / 2, x + lean, top);
    g.stroke();
    for (let k = 0; k < 7; k += 1) {
      const a = Math.PI * (0.94 + (k / 6) * 1.12);
      const [ex, ey] = [x + lean + Math.cos(a) * 50, top + Math.sin(a) * 34 + 22];
      g.beginPath();
      g.moveTo(x + lean, top);
      g.quadraticCurveTo(x + lean + Math.cos(a) * 34, top + Math.sin(a) * 46 - 6, ex, ey);
      g.quadraticCurveTo(x + lean + Math.cos(a) * 24, top + Math.sin(a) * 22, x + lean, top);
      g.fill();
    }
  }
}

function octopus(g: CanvasRenderingContext2D): void {
  background(g, "#1f6f78");
  g.fillStyle = "rgba(246,235,217,0.35)";
  for (const [x, y, r] of [[18, 40, 9], [40, 74, 5], [108, 60, 7], [100, 30, 4], [22, 470, 6], [106, 440, 9]] as const) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = g.fillStyle = "#e8652d";
  g.lineCap = "round";
  for (let k = 0; k < 6; k += 1) {
    const x = 34 + k * 12;
    const way = k % 2 ? 1 : -1;
    for (let part = 0; part < 26; part += 1) {
      const t = part / 25;
      g.beginPath();
      g.arc(x + (x - 64) * t * 0.7 + Math.sin(t * 8 + k) * 16 * t * way, 226 + t * (180 + (k % 3) * 34), 12 - t * 9, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.beginPath();
  g.ellipse(64, 172, 46, 64, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#c9471d";
  for (const [x, y, r] of [[44, 132, 7], [82, 126, 5], [66, 146, 4]] as const) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  for (const x of [46, 82]) for (const [r, color] of [[12, CREAM], [6, PLUM]] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, 190, r, 0, Math.PI * 2);
    g.fill();
  }
}

function bolt(g: CanvasRenderingContext2D): void {
  background(g, YELLOW);
  g.fillStyle = RED;
  for (let k = -3; k < 14; k += 2) {
    g.beginPath();
    [[0, k * 46], [W, k * 46 - 70], [W, k * 46 - 34], [0, k * 46 + 36]].forEach(([x, y]) => g.lineTo(x!, y!));
    g.fill();
  }
  const path = [[78, 24], [22, 270], [60, 262], [40, 488], [108, 208], [70, 218], [102, 24]] as const;
  for (const [grow, color] of [[10, PLUM], [0, CREAM]] as const) {
    g.fillStyle = g.strokeStyle = color;
    g.lineWidth = grow * 2;
    g.lineJoin = "round";
    g.beginPath();
    path.forEach(([x, y]) => g.lineTo(x, y));
    g.closePath();
    g.fill();
    if (grow) g.stroke();
  }
}

function koi(g: CanvasRenderingContext2D): void {
  background(g, "#1d4f63");
  g.strokeStyle = "rgba(124,195,189,0.4)";
  g.lineWidth = 3;
  for (const [x, y] of [[20, 90], [112, 250], [26, 420]] as const) for (const r of [16, 28, 40]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.stroke();
  }
  const fish = (x: number, y: number, turn: number, main: string, spot: string): void => {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.fillStyle = main;
    g.beginPath();
    g.moveTo(0, -78);
    g.bezierCurveTo(34, -62, 28, 20, 6, 62);
    g.bezierCurveTo(26, 78, 30, 100, 22, 112);
    g.bezierCurveTo(8, 104, 2, 92, 0, 80);
    g.bezierCurveTo(-2, 92, -8, 104, -22, 112);
    g.bezierCurveTo(-30, 100, -26, 78, -6, 62);
    g.bezierCurveTo(-28, 20, -34, -62, 0, -78);
    g.fill();
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(side * 22, -34);
      g.quadraticCurveTo(side * 54, -20, side * 44, 6);
      g.quadraticCurveTo(side * 30, -4, side * 22, -14);
      g.fill();
    }
    g.fillStyle = spot;
    for (const [sx, sy, rx, ry] of [[-5, -46, 15, 15], [8, -4, 12, 20], [-3, 42, 6, 13]] as const) {
      g.beginPath();
      g.ellipse(sx, sy, rx, ry, 0.3, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = PLUM;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.arc(side * 11, -62, 3.2, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  };
  fish(48, 150, 0.35, CREAM, RED);
  fish(80, 356, Math.PI + 0.3, "#ee7f2d", CREAM);
}

function bones(g: CanvasRenderingContext2D): void {
  background(g, PLUM);
  g.strokeStyle = g.fillStyle = CREAM;
  g.lineCap = "round";
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(64, 130);
  g.lineTo(64, 420);
  g.stroke();
  g.lineWidth = 7;
  for (let k = 0; k < 9; k += 1) {
    const [y, w] = [160 + k * 27, 44 - Math.abs(k - 2) * 4.2];
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(64, y);
      g.quadraticCurveTo(64 + side * w * 0.7, y + 2, 64 + side * w, y + 20);
      g.stroke();
    }
  }
  g.beginPath();
  g.moveTo(64, 34);
  g.bezierCurveTo(112, 70, 108, 130, 64, 140);
  g.bezierCurveTo(20, 130, 16, 70, 64, 34);
  g.fill();
  g.beginPath();
  [[64, 404], [104, 470], [64, 448], [24, 470]].forEach(([x, y]) => g.lineTo(x!, y!));
  g.fill();
  g.fillStyle = RED;
  for (const x of [46, 82]) star(g, x, 92, 11);
}

function night(g: CanvasRenderingContext2D): void {
  const sky = g.createLinearGradient(0, 0, 0, H);
  for (const [at, color] of [[0, "#1c2145"], [0.5, "#4a3a6b"], [0.8, "#b0566c"], [1, "#f29a4c"]] as const) sky.addColorStop(at, color);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  g.fillStyle = CREAM;
  for (let k = 0; k < 60; k += 1) {
    const [x, y] = [(k * 47.3) % W, (k * 91.7) % 330];
    g.globalAlpha = 0.45 + (k % 4) * 0.18;
    g.fillRect(x, y, 1.5 + (k % 3), 1.5 + (k % 3));
  }
  g.globalAlpha = 1;
  g.beginPath();
  g.arc(78, 110, 30, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#282a50";
  g.beginPath();
  g.arc(90, 102, 26, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = YELLOW;
  star(g, 34, 190, 9);
  star(g, 100, 236, 6);
  for (const [base, color] of [[372, "#5b3f5e"], [420, "#38293f"]] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, H);
    [[0, 30], [22, -14], [44, 24], [70, -34], [98, 18], [W, -8]].forEach(([x, y]) => g.lineTo(x!, base + y!));
    g.lineTo(W, H);
    g.fill();
  }
}

const SHOP_PAINT: Record<string, { bike: number; paint: (g: CanvasRenderingContext2D) => void }> = {
  b_welle: { bike: 0x1f5f78, paint: wave },
  b_schach: { bike: 0x3d2f3b, paint: checks },
  b_palme: { bike: 0xb0566c, paint: palms },
  b_krake: { bike: 0xe8652d, paint: octopus },
  b_blitz: { bike: 0xf5b83a, paint: bolt },
  b_koi: { bike: 0x1d4f63, paint: koi },
  b_skelett: { bike: 0xf6ebd9, paint: bones },
  b_nacht: { bike: 0x4a3a6b, paint: night },
};

/** Index = rank that unlocks it: Neuling, Könner, Profi, Legende. Behind them the ones from the shop, in the order of SHOP_BOARDS. */
export const BOARD_STYLES: readonly BoardStyle[] = [
  { name: "Standard", bike: 0xd94b26, paint: null },
  { name: "Sonnenaufgang", bike: 0x2f9c9c, paint: sunrise },
  { name: "Flammen", bike: 0x6a4a78, paint: flames },
  { name: "Goldstern", bike: 0xe3a62c, paint: legend },
  ...SHOP_BOARDS.map((item): BoardStyle => ({ name: item.name, ...SHOP_PAINT[item.id]! })),
];
/** Paint of bikes and vehicles for a design; `art` is the picture of the player if it is painted by hand. */
export const bikeTone = (index: number, art = myArt.board): number => (index === OWN_BOARD ? artTint(art) : BOARD_STYLES[index]?.bike ?? BOARD_STYLES[0]!.bike);

/** What a friend sent can come from a newer version. */
export const knownDesign = (index: number | undefined): number => (index === OWN_BOARD ? OWN_BOARD : Math.min(BOARD_STYLES.length - 1, index ?? 0));

/** So many come with the ranks. */
export const RANK_STYLES = 4;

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
export function wearBoard(root: THREE.Object3D, index: number, art = myArt.board): void {
  const map = index === OWN_BOARD ? artTexture(art, "board") : sheetOf(index);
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
export function wearBike(root: THREE.Object3D, own: number, index: number, art = myArt.board): void {
  const from = new THREE.Color(own);
  const dark = new THREE.Color(new THREE.Color(own).multiplyScalar(0.62).getHex());
  const to = index === 0 ? from : new THREE.Color(bikeTone(index, art));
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
