import { cellCoords, cellHeight, vegetationRoll, vertexSand, type CityState } from "../../../shared/src/index.ts";

const LAND: Record<string, [number, number, number]> = {
  temperate: [130, 186, 80],
  arid: [218, 164, 102],
  alpine: [92, 148, 84],
  tropical: [68, 170, 74],
  archipelago: [114, 186, 92],
};

const TREE: Record<string, [number, number, number]> = {
  temperate: [68, 138, 62],
  arid: [134, 152, 82],
  alpine: [44, 98, 76],
  tropical: [36, 128, 56],
  archipelago: [60, 142, 74],
};

const BEACH: Record<string, [number, number, number]> = {
  temperate: [234, 214, 160],
  arid: [238, 206, 154],
  alpine: [198, 204, 202],
  tropical: [250, 232, 184],
  archipelago: [246, 228, 182],
};

const WATER_DEEP: Record<string, [number, number, number]> = {
  temperate: [23, 96, 140],
  arid: [24, 102, 140],
  alpine: [18, 78, 132],
  tropical: [14, 106, 142],
  archipelago: [20, 102, 144],
};

const WATER_SHALLOW: Record<string, [number, number, number]> = {
  temperate: [44, 136, 178],
  arid: [58, 162, 184],
  alpine: [46, 136, 190],
  tropical: [38, 182, 194],
  archipelago: [48, 162, 194],
};

/** Top-down PNG-like paint of terrain for the lobby preview. */
export function paintMapPreview(canvas: HTMLCanvasElement, city: CityState): void {
  const size = Math.max(city.width, city.height);
  const scale = Math.max(2, Math.floor(256 / size));
  canvas.width = city.width * scale;
  canvas.height = city.height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const biome = city.gen?.biome ?? "temperate";
  const land = LAND[biome] ?? LAND.temperate;
  const tree = TREE[biome] ?? TREE.temperate;
  const beachCol = BEACH[biome] ?? BEACH.temperate;
  const waterDeep = WATER_DEEP[biome] ?? WATER_DEEP.temperate;
  const waterShallow = WATER_SHALLOW[biome] ?? WATER_SHALLOW.temperate;
  const forest = city.gen?.forest ?? 50;
  const seed = city.gen?.seed ?? 1;
  const image = ctx.createImageData(canvas.width, canvas.height);
  const data = image.data;
  for (let index = 0; index < city.terrain.length; index += 1) {
    const { x, y } = cellCoords(city, index);
    const water = city.terrain[index] === 1;
    const beach = city.terrain[index] === 2;
    let r = waterShallow[0];
    let g = waterShallow[1];
    let b = waterShallow[2];
    if (beach) {
      r = beachCol[0];
      g = beachCol[1];
      b = beachCol[2];
    } else if (!water) {
      const h = cellHeight(city, x, y);
      const hN = y > 0 ? cellHeight(city, x, y - 1) : h;
      const hW = x > 0 ? cellHeight(city, x - 1, y) : h;
      const hillShade = Math.max(-22, Math.min(22, ((h - hN) + (h - hW)) * 14));
      const shade = (((x * 13 + y * 7) % 5) - 2) * 3 + hillShade;
      r = Math.max(0, Math.min(255, Math.round(land[0] + shade)));
      g = Math.max(0, Math.min(255, Math.round(land[1] + shade * 0.9)));
      b = Math.max(0, Math.min(255, Math.round(land[2] + shade * 0.7)));
      if (biome === "alpine" && h > 4.0) {
        r = 242;
        g = 246;
        b = 250;
      } else if (biome === "alpine" && h > 2.7) {
        r = Math.round(138 + hillShade * 0.7);
        g = Math.round(146 + hillShade * 0.7);
        b = Math.round(154 + hillShade * 0.7);
      } else if (biome === "arid" && h > 2.1) {
        r = Math.min(255, Math.round(196 + hillShade * 0.8));
        g = Math.min(255, Math.round(118 + hillShade * 0.5));
        b = Math.min(255, Math.round(76 + hillShade * 0.4));
      } else if (biome === "arid" && vertexSand(city, x, y) > 0.1) {
        r = 104;
        g = 176;
        b = 78;
      } else if (vegetationRoll(x, y, seed) < forest * 0.72) {
        r = Math.max(0, Math.min(255, Math.round(tree[0] + hillShade * 0.45)));
        g = Math.max(0, Math.min(255, Math.round(tree[1] + hillShade * 0.45)));
        b = Math.max(0, Math.min(255, Math.round(tree[2] + hillShade * 0.45)));
      }
    } else {
      const deep = ((x + y) % 4) === 0;
      r = deep ? waterDeep[0] : waterShallow[0];
      g = deep ? waterDeep[1] : waterShallow[1];
      b = deep ? waterDeep[2] : waterShallow[2];
    }
    for (let py = 0; py < scale; py += 1) {
      for (let px = 0; px < scale; px += 1) {
        const slot = ((y * scale + py) * canvas.width + (x * scale + px)) * 4;
        data[slot] = r;
        data[slot + 1] = g;
        data[slot + 2] = b;
        data[slot + 3] = 255;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
}
