/**
 * "Modellbau" look for every building (docs/STYLE.md): one warm palette, roof tiles, window bars,
 * a few lit rooms by day. Works on the finished part lists, so all models get it at once.
 */
import * as THREE from "three";
import type { Part } from "./models.ts";

export const STYLE = {
  brick: 0xd9482c,
  tile: 0xe8652d,
  ochre: 0xf0a83c,
  yellow: 0xf5b83a,
  cream: 0xf6ebd9,
  white: 0xfaf6ee,
  plum: 0x5b4c58,
  teal: 0x2f9c9c,
  leaf: 0x5c9a42,
  wood: 0x9a5f3a,
  stone: 0xc9bfb4,
  glass: 0x86b2bd,
  lamp: 0xffd27a,
} as const;

/** Walls of homes and shops: picked per building in the shader. Mostly light, now and then a strong one. */
export const WALL_PAINTS = [0xf6ebd9, 0xfaf6ee, 0xefb795, 0xf2c46a, 0x8fc4bb, 0xe0644a, 0xf3dcc0, 0xc9d3a4];

const hsl = { h: 0, s: 0, l: 0 };
const tmp = new THREE.Color();
const known = new Map<number, number>();

/** Any old model colour → the nearest colour of the palette family (lightness mostly stays, so the modelling stays readable). */
export function styleColor(hex: number): number {
  let out = known.get(hex);
  if (out !== undefined) return out;
  tmp.setHex(hex).getHSL(hsl, THREE.SRGBColorSpace);
  let { h, s, l } = hsl;
  h *= 360;
  if (s < 0.13) {
    // Greys: warm. Dark ones turn plum, light ones cream
    if (l < 0.42) { h = 318; s = 0.1; l = 0.2 + l * 0.42; }
    else { h = 32; s = l > 0.78 ? 0.5 : 0.17; l = Math.min(0.95, l + 0.09); }
  } else if (h >= 185 && h < 265) {
    if (l < 0.48 && s < 0.5) { h = 322; s = 0.11; l = 0.2 + l * 0.48; } // slate roofs → plum
    else if (l < 0.75) { h = 186; s = Math.max(s, 0.42); }
  } else if (h >= 140 && h < 185) {
    h = 180; s = Math.max(s, 0.5); l = Math.max(l, 0.37); // bottle green → teal
  } else if (h >= 62 && h < 140) {
    h = 92 + (h - 100) * 0.3; s = Math.max(s, 0.42); l = Math.max(0.36, l + 0.03);
  } else if (h < 20 || h >= 340) {
    if (s > 0.33 && l < 0.66) { h = 10 + (h < 20 ? h * 0.4 : 0); s = Math.max(s, 0.68); l = Math.max(0.4, l); } // red brick and tiles
    else { h = 20; s = Math.max(0.3, s); l = Math.min(0.85, l + 0.08); }
  } else if (h < 62) {
    if (l < 0.5 && s < 0.6) { h = 22; s = Math.max(0.42, s); l = Math.max(0.29, l + 0.05); } // wood
    else if (l > 0.72) { s = Math.min(0.75, s + 0.08); l = Math.min(0.94, l + 0.04); }
    else { s = Math.min(0.9, s + 0.14); l = Math.min(0.8, l + 0.05); }
  }
  out = tmp.setHSL(h / 360, s, l, THREE.SRGBColorSpace).getHex();
  known.set(hex, out);
  return out;
}

function jitter(hex: number, seed: number, amount: number): number {
  const f = 1 + (fract(Math.sin(seed * 12.9898) * 43758.5453) - 0.5) * amount;
  tmp.setHex(hex);
  tmp.setRGB(Math.min(1, tmp.r * f), Math.min(1, tmp.g * f), Math.min(1, tmp.b * f));
  return tmp.getHex();
}
const fract = (v: number): number => v - Math.floor(v);

/** Models whose walls get one of WALL_PAINTS (homes, shops, offices and their variants). */
const PAINTED = /^(cottage|apartments|tower|shop|office)/;

const NONE: ReadonlySet<number> = new Set();

/** `exact`: paints picked by the players, neither mapped to the palette nor varied. */
export function styleParts(key: string, parts: Part[], win: number, exact: ReadonlySet<number> = NONE): Part[] {
  const out: Part[] = [];
  let wall: Part | null = null;
  for (const p of parts) {
    if (p.shape === "box" && p.sy >= 2 && p.color !== win && !p.window && (!wall || p.sx * p.sy * p.sz > wall.sx * wall.sy * wall.sz)) wall = p;
  }
  const paint = PAINTED.test(key) && wall ? wall.color : -1;
  let n = 0;
  for (const p of parts) {
    n += 1;
    const pane = p.window === true || p.color === win;
    if (!pane) {
      const picked = exact.has(p.color);
      const color = picked ? p.color : styleColor(p.color);
      out.push({ ...p, color, paint: p.color === paint && !picked });
      if (p.shape === "box" && p.rx && !p.rz && Math.abs(p.rx) > 0.3 && Math.abs(p.rx) < 0.9 && p.sx > 3 && p.sz > 1.6 && p.sy < 0.4) tiles(p, color, n, out);
      continue;
    }
    // A few rooms are lit by day as well
    const lit = fract(Math.sin((p.x * 3.1 + p.y * 7.7 + p.z * 5.3 + n) * 78.233) * 43758.5453) < 0.18;
    out.push({ ...p, window: true, color: lit ? STYLE.lamp : STYLE.glass });
    bars(p, wall, out);
  }
  return out;
}

/**
 * Park models (stands, rides, props): palette colours, shrubs with flat facets, tile rows on small roofs.
 * White and neutral light grey stay as they are: those parts take the colour of the ride.
 */
export function parkStyle(parts: Part[]): Part[] {
  const out: Part[] = [];
  let n = 0;
  for (const p of parts) {
    n += 1;
    const neutral = p.color >= 0xd0d0d0 && p.color % 0x10101 === 0;
    const color = neutral ? p.color : styleColor(p.color);
    tmp.setHex(p.color).getHSL(hsl, THREE.SRGBColorSpace);
    const green = hsl.h > 0.2 && hsl.h < 0.42 && hsl.s > 0.14;
    out.push(p.shape === "sphere" && green && p.sx >= 0.14 ? { ...p, shape: "blob", color } : { ...p, color });
    const tilt = Math.abs(p.rx ?? 0);
    if (p.shape === "box" && tilt > 0.4 && tilt < 0.9 && !p.rz && !p.ry && p.sx > 1.3 && p.sz > 0.5) tiles(p, color, n, out, 0.34, 0.26);
  }
  return out;
}

/** White bars in front of a window: one upright, and a cross bar on tall panes. */
function bars(p: Part, wall: Part | null, out: Part[]): void {
  if (p.shape !== "box" || p.rx || p.ry || p.rz) return;
  const alongX = p.sz < p.sx;
  const wide = alongX ? p.sx : p.sz;
  const deep = alongX ? p.sz : p.sx;
  if (deep > 0.3 || wide < 0.55 || p.sy < 0.5) return;
  const off = alongX ? p.z - (wall?.z ?? 0) : p.x - (wall?.x ?? 0);
  const side = off < 0 ? -1 : 1;
  const face = side * (deep / 2 + 0.012);
  const ry = alongX ? (side > 0 ? 0 : Math.PI) : (side * Math.PI) / 2;
  const bar = (along: number, y: number, w: number, h: number): void => {
    out.push({ shape: "plate", x: p.x + (alongX ? along : face), y, z: p.z + (alongX ? face : along), sx: w, sy: h, sz: 0, color: STYLE.white, ry });
  };
  const ups = Math.min(5, Math.max(1, Math.round(wide / 0.95) - (wide > 1.5 ? 1 : 0)));
  for (let i = 1; i <= ups; i += 1) bar(-wide / 2 + (wide * i) / (ups + 1), p.y, 0.07, p.sy);
  const rows = Math.min(8, Math.round(p.sy / 1.15));
  for (let i = 1; i <= rows; i += 1) bar(0, p.y - p.sy / 2 + (p.sy * (rows === 1 ? 0.64 : i / (rows + 1))), wide, 0.07);
}

/** Rows of roof tiles, each a little different, on a sloped roof panel. */
function tiles(p: Part, color: number, seed: number, out: Part[], wide = 0.85, deep = 0.72): void {
  const cols = Math.min(9, Math.round(p.sx / wide));
  const rows = Math.min(5, Math.max(2, Math.round(p.sz / deep)));
  const cos = Math.cos(p.rx!);
  const sin = Math.sin(p.rx!);
  const up = p.sy / 2 + (wide < 0.5 ? 0.012 : 0.02);
  const w = p.sx / cols;
  const d = p.sz / rows;
  for (let r = 0; r < rows; r += 1) {
    const lz = -p.sz / 2 + d * (r + 0.5);
    for (let c = 0; c < cols; c += 1) {
      const shift = r % 2 === 0 ? 0 : 0.18;
      const lx = -p.sx / 2 + w * (c + 0.5) + shift * (c === cols - 1 ? 0 : w);
      out.push({
        shape: "plate", x: p.x + lx, y: p.y + up * cos - lz * sin, z: p.z + up * sin + lz * cos,
        sx: w * 0.93, sy: d * 0.9, sz: 0, color: jitter(color, seed * 31 + r * 7 + c * 3.3, 0.34), rx: p.rx! - Math.PI / 2,
      });
    }
  }
}
