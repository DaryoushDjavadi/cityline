/**
 * Bottom of the surf reefs: one picture for all of them, made once. Colour in rgb, height of the coral in alpha.
 * The reef shader looks through the surface onto it, so coral stands on the sand instead of being painted on the water.
 */
import * as THREE from "three";

/** World units one picture covers, and its size. */
export const REEF_TILE = 44;
const SIZE = 512;

/** Coral colours of the model world: warm heads, plum fans, mustard plates, green tables. */
const CORAL: readonly (readonly [number, number, number])[] = [
  [196, 96, 74], [214, 142, 66], [126, 76, 104], [92, 128, 84], [178, 116, 96], [222, 178, 104], [84, 104, 98],
];

/** Pixels of the picture, repeats at every edge. */
export function reefFloorPixels(size = SIZE): Uint8Array {
  const px = new Uint8Array(size * size * 4);
  let dice = 90210;
  const roll = (): number => {
    dice = (Math.imul(dice, 1664525) + 1013904223) >>> 0;
    return dice / 4294967296;
  };
  for (let i = 0; i < px.length; i += 4) {
    px[i] = 226;
    px[i + 1] = 210;
    px[i + 2] = 160;
  }
  const scale = size / REEF_TILE;
  /** A dome with a lobed edge. */
  const head = (cx: number, cy: number, radius: number, high: number, color: readonly [number, number, number]): void => {
    const lobes = 4 + Math.floor(roll() * 5);
    const turn = roll() * 6.28;
    const deep = 0.08 + roll() * 0.16;
    const r = radius * scale;
    const reach = Math.ceil(r * (1 + deep));
    for (let dy = -reach; dy <= reach; dy += 1) {
      for (let dx = -reach; dx <= reach; dx += 1) {
        const edge = r * (1 + deep * Math.sin(Math.atan2(dy, dx) * lobes + turn));
        const k = Math.hypot(dx, dy) / edge;
        if (k >= 1) continue;
        const h = high * Math.pow(1 - k * k, 0.45) * 255;
        const x = (((Math.round(cx) + dx) % size) + size) % size;
        const y = (((Math.round(cy) + dy) % size) + size) % size;
        const i = (y * size + x) * 4;
        if (h <= px[i + 3]!) continue;
        // Paler on top, like coral with sun on it
        const lit = 0.72 + 0.4 * (1 - k * k);
        px[i] = Math.min(255, color[0] * lit);
        px[i + 1] = Math.min(255, color[1] * lit);
        px[i + 2] = Math.min(255, color[2] * lit);
        px[i + 3] = h;
      }
    }
  };
  // Coral grows in groups with sand between them
  for (let g = 0; g < 26; g += 1) {
    const gx = roll() * size;
    const gy = roll() * size;
    const main = CORAL[Math.floor(roll() * CORAL.length)]!;
    const wide = 1.6 + roll() * 2.6;
    const count = 7 + Math.floor(wide * 5);
    for (let i = 0; i < count; i += 1) {
      const a = roll() * 6.28;
      const d = Math.sqrt(roll()) * wide * scale;
      const middle = 1 - d / (wide * scale);
      head(gx + Math.cos(a) * d, gy + Math.sin(a) * d, 0.28 + roll() * 0.5 + middle * 0.75, 0.3 + roll() * 0.3 + middle * 0.4, roll() < 0.62 ? main : CORAL[Math.floor(roll() * CORAL.length)]!);
    }
  }
  // Single stones on the sand
  for (let i = 0; i < 90; i += 1) head(roll() * size, roll() * size, 0.14 + roll() * 0.34, 0.12 + roll() * 0.2, CORAL[Math.floor(roll() * CORAL.length)]!);
  return px;
}

let shared: THREE.DataTexture | null = null;

/** The one texture all reefs use. */
export function reefFloorTexture(): THREE.DataTexture {
  if (shared) return shared;
  shared = new THREE.DataTexture(reefFloorPixels(), SIZE, SIZE, THREE.RGBAFormat);
  shared.wrapS = shared.wrapT = THREE.RepeatWrapping;
  shared.magFilter = THREE.LinearFilter;
  shared.minFilter = THREE.LinearMipmapLinearFilter;
  shared.generateMipmaps = true;
  shared.anisotropy = 4;
  shared.needsUpdate = true;
  return shared;
}
