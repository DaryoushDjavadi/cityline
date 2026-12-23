import { cellCoords, cellHeight, vegetationRoll, vertexSand, type CityState } from "../../../shared/src/index.ts";

const LAND: Record<string, [number, number, number]> = {
  temperate: [132, 184, 78],
  arid: [214, 166, 106],
  alpine: [100, 154, 82],
  tropical: [80, 168, 76],
  archipelago: [118, 184, 90],
};

const TREE: Record<string, [number, number, number]> = {
  temperate: [74, 144, 68],
  arid: [152, 158, 92],
  alpine: [54, 110, 82],
  tropical: [44, 136, 62],
  archipelago: [66, 144, 74],
};

const BEACH: Record<string, [number, number, number]> = {
  temperate: [234, 214, 160],
  arid: [232, 206, 160],
  alpine: [208, 212, 206],
  tropical: [245, 226, 178],
  archipelago: [242, 225, 178],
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
      const shade = ((x * 13 + y * 7) % 5) - 2;
      r = land[0] + shade * 4;
      g = land[1] + shade * 3;
      b = land[2] + shade * 2;
      const h = cellHeight(city, x, y);
      if (biome === "alpine" && h > 4.2) {
        r = 240;
        g = 244;
        b = 248;
      } else if (biome === "arid" && vertexSand(city, x, y) > 0.1) {
        r = 120;
        g = 178;
        b = 84;
      } else if (vegetationRoll(x, y, seed) < forest * 0.72) {
        r = tree[0];
        g = tree[1];
        b = tree[2];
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
