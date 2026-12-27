/** Deterministic noise shared by the terrain generators: same input, same value on every device. */

export function mulberry(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x165667b1) >>> 0;
    return state / 4294967296;
  };
}

export function fbm(x: number, y: number, seed: number, scale: number): number {
  const a = valueNoise(x * scale, y * scale, seed);
  const b = valueNoise(x * scale * 2.1, y * scale * 2.1, seed + 17);
  const c = valueNoise(x * scale * 4.3, y * scale * 4.3, seed + 41);
  return a * 0.55 + b * 0.3 + c * 0.15;
}

export function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = fade(x - x0);
  const ty = fade(y - y0);
  const a = hash2(x0, y0, seed);
  const b = hash2(x0 + 1, y0, seed);
  const c = hash2(x0, y0 + 1, seed);
  const d = hash2(x0 + 1, y0 + 1, seed);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}

function fade(t: number): number {
  return t * t * (3 - 2 * t);
}

export function hash2(x: number, y: number, seed: number): number {
  let hash = Math.imul(x + seed * 13, 374761393) ^ Math.imul(y + seed * 7, 668265263);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}
