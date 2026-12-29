/** Pictures painted by players, as textures: loaded once by id, blank paper until they are there. */
import * as THREE from "three";
import { ART_SIZE, type ArtKind } from "../../../shared/src/art.ts";
import { apiUrl } from "../game/serverUrl.ts";

/** What this player wears right now (from the profile). */
export const myArt: { board: string } = { board: "" };

interface Sheet {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  state: "loading" | "ready" | "gone";
  tint: number;
  waiting: (() => void)[];
}
const sheets = new Map<string, Sheet>();
const PAPER = "#f6ebd9";
export const artUrl = (id: string): string => apiUrl(`/api/art/${id}`);

/** The colour one sees most, paper and black left out: bikes and jetskis get it. */
function mainTone(canvas: HTMLCanvasElement): number {
  const small = document.createElement("canvas");
  small.width = small.height = 16;
  const g = small.getContext("2d", { willReadFrequently: true });
  if (!g) return 0xe8652d;
  g.drawImage(canvas, 0, 0, 16, 16);
  const data = g.getImageData(0, 0, 16, 16).data;
  let [r, gr, b, sum] = [0, 0, 0, 0.001];
  for (let i = 0; i < data.length; i += 4) {
    const [x, y, z] = [data[i]!, data[i + 1]!, data[i + 2]!];
    const weight = ((Math.max(x, y, z) - Math.min(x, y, z)) / 255) ** 2 * (data[i + 3]! / 255);
    r += x * weight;
    gr += y * weight;
    b += z * weight;
    sum += weight;
  }
  return sum < 0.2 ? 0x5b4c58 : (Math.round(r / sum) << 16) | (Math.round(gr / sum) << 8) | Math.round(b / sum);
}

function sheetFor(id: string, kind: ArtKind): Sheet {
  const known = sheets.get(id);
  if (known) return known;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = ART_SIZE[kind];
  const g = canvas.getContext("2d");
  if (g && (kind === "board" || kind === "flag")) {
    g.fillStyle = PAPER;
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const sheet: Sheet = { canvas, texture, state: "loading", tint: 0xe8652d, waiting: [] };
  sheets.set(id, sheet);
  return sheet;
}

function finish(sheet: Sheet, source: CanvasImageSource | null): void {
  const g = sheet.canvas.getContext("2d");
  if (source && g) {
    g.clearRect(0, 0, sheet.canvas.width, sheet.canvas.height);
    g.drawImage(source, 0, 0, sheet.canvas.width, sheet.canvas.height);
    sheet.tint = mainTone(sheet.canvas);
    sheet.texture.needsUpdate = true;
  }
  sheet.state = source ? "ready" : "gone";
  for (const done of sheet.waiting.splice(0)) done();
}

function load(id: string, kind: ArtKind): Sheet {
  const known = sheets.get(id);
  if (known) return known;
  const sheet = sheetFor(id, kind);
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.onload = () => finish(sheet, image);
  image.onerror = () => {
    finish(sheet, null);
    // No connection for a moment: whoever asks later tries again
    window.setTimeout(() => sheets.delete(id), 60_000);
  };
  image.src = artUrl(id);
  return sheet;
}

export const artTexture = (id: string, kind: ArtKind): THREE.CanvasTexture | null => (id ? load(id, kind).texture : null);
export const artTint = (id: string): number => (id ? load(id, "board").tint : 0xe8652d);
/** False while the picture is still on its way. */
export const artReady = (id: string | undefined, kind: ArtKind): boolean => !id || load(id, kind).state !== "loading";
export function whenArt(id: string, kind: ArtKind, done: () => void): void {
  const sheet = load(id, kind);
  if (sheet.state === "loading") sheet.waiting.push(done);
  else done();
}
/** Just painted here: no need to fetch it. */
export function knowArt(id: string, kind: ArtKind, canvas: HTMLCanvasElement): void {
  if (sheets.get(id)?.state !== "ready") finish(sheetFor(id, kind), canvas);
}

const prints = new Map<string, THREE.MeshStandardMaterial>();
/** Cloth print with see-through ground, shared by everyone who wears it. */
export function printMaterial(id: string): THREE.MeshStandardMaterial {
  let material = prints.get(id);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ map: artTexture(id, "shirt"), transparent: true, alphaTest: 0.02, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
    material.userData.shared = true;
    prints.set(id, material);
  }
  return material;
}
