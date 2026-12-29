/** More hair and clothes for the figures. Shapes: figureShapes.ts, the figure itself: figureBuilder.ts. */
import * as THREE from "three";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import type { Tones } from "./figureBuilder.ts";
import { Profile, type Sculptor, curveOf, headShell, mirrored, onHead, pillow, ramp, sheet, strand } from "./figureShapes.ts";

const CREAM = 0xfaf3e4;
const BRASS = 0xe8b13d;
type P3 = [number, number, number];

/** Hair that is tied, twisted or cut in one of the newer ways. `cap` and `curtain` come from the builder. */
export function sculptNewHair(head: Sculptor, style: AvatarConfig["hairStyle"], tone: Tones, hat: boolean, tools: {
  cap: (volume: number, line?: (a: number) => number, color?: number, grooves?: number, swirl?: number) => void;
  curtain: (length: number, open: number, wave: number, curl: number) => void;
  fringe: (from: number, to: number, count: number, low: number, sweep: number, r?: number) => void;
  strands: (list: P3[][], radii: number[], flat?: number) => void;
  shaved: number;
}): boolean {
  const { hair, hairDark, hairLight } = tone;
  const { cap, curtain, fringe, strands, shaved } = tools;
  if (style === "wavy") {
    cap(0.026);
    curtain(0.42, 1.02, 0.03, 0.06);
    fringe(10, 62, 7, 18, -16, 0.036);
    fringe(4, -58, 7, 20, 14, 0.036);
    return true;
  }
  if (style === "mullet") {
    cap(0.022);
    // Short at the sides, long tufts down the neck
    for (let k = 0; k < 24; k += 1) {
      const row = k % 2;
      const a = 118 + (k / 23) * 124;
      const from = onHead(a, 6 - row * 14, 0.004);
      const out = THREE.MathUtils.degToRad(a);
      const low = -0.235 - ((k * 5) % 4) * 0.012 - 0.03 * Math.cos(out + Math.PI);
      head.add(strand([[from.x, from.y, from.z], [Math.sin(out) * 0.176, -0.1, Math.cos(out) * 0.18 - 0.006], [Math.sin(out) * 0.128, -0.17, Math.cos(out) * 0.13 - 0.03], [Math.sin(out) * 0.142, low, Math.cos(out) * 0.13 - 0.056 - row * 0.012]], [0.024, 0.031, 0.029, 0.004], { flat: 0.6, seg: 8, rows: 16 }), k % 3 === 1 ? hairLight : k % 3 === 2 ? hairDark : hair);
    }
    fringe(-52, 44, 9, 36, 10, 0.034);
    return true;
  }
  if (style === "undercut") {
    cap(0.002, undefined, shaved, 40);
    if (!hat) {
      cap(0.02, (a) => 44 + 4 * Math.cos(THREE.MathUtils.degToRad(a)) - 6 * ramp(60, 100, Math.abs(a)), hair, 26);
      strands(Array.from({ length: 9 }, (_, k) => {
        const up = 46 + k * 5.4;
        return [[-34 + k * 2, up + 4, 0.012], [-6 + k * 2, up + 7, 0.046], [36 + k * 3, up - 3, 0.044], [60 + k * 4, up - 20, 0.012]] as P3[];
      }), [0.012, 0.03, 0.03, 0.006], 0.6);
    }
    return true;
  }
  if (style === "spacebuns") {
    cap(0.012, undefined, hair, 26);
    if (!hat) {
      strands(Array.from({ length: 10 }, (_, k) => {
        const a = -54 + k * 12;
        const side = a < 0 ? -1 : 1;
        return [[a, 43 - Math.abs(a) * 0.16, 0.002], [a * 1.1, 56, 0.014], [side * 58, 62, 0.014]] as P3[];
      }), [0.01, 0.026, 0.012], 0.3);
      for (const side of [-1, 1]) {
        const root = onHead(side * 62, 58, 0.05);
        head.add(new THREE.TorusGeometry(0.036, 0.011, 8, 18), tone.shirt, { at: onHead(side * 62, 58, 0.016), turn: [Math.PI * 0.5 - 0.3, 0, side * -0.55] });
        head.add(pillow(0.115, 0.1, 0.115, 1, 14), hair, { at: root });
        const coil = Array.from({ length: 22 }, (_, k) => {
          const a = side * k * 0.66;
          const r = 0.06 * Math.sin(0.25 + (k / 21) * 1.45);
          return new THREE.Vector3(root.x + Math.sin(a) * r, root.y - 0.016 + (1 - k / 21) * 0.062, root.z + Math.cos(a) * r);
        });
        head.add(strand(coil, [0.004, 0.012, 0.013, 0.011], { seg: 7, rows: 46 }), hairLight);
      }
      strands([-1, 1].map((side) => [[side * 60, 26, 0.01], [side * 66, 2, 0.016], [side * 64, -26, 0.012]] as P3[]), [0.008, 0.01, 0.002]);
    }
    return true;
  }
  if (style === "topknot") {
    cap(0.01, undefined, hair, 28);
    if (!hat) {
      strands(Array.from({ length: 11 }, (_, k) => {
        const a = -150 + k * 30;
        return [[a, 34 - 8 * Math.cos(THREE.MathUtils.degToRad(a)) + 12, 0.004], [a, 64, 0.012], [180, 84, 0.012]] as P3[];
      }), [0.01, 0.026, 0.012], 0.3);
      const root = onHead(180, 78, 0.04);
      head.add(new THREE.TorusGeometry(0.03, 0.01, 8, 16), 0x3a2c26, { at: onHead(180, 78, 0.012), turn: [Math.PI * 0.5 - 0.2, 0, 0] });
      head.add(pillow(0.095, 0.09, 0.095, 1, 14), hair, { at: root });
      for (let k = 0; k < 3; k += 1) head.add(strand([[root.x - 0.04, root.y - 0.014 + k * 0.018, root.z + 0.012], [root.x, root.y + 0.01 + k * 0.016, root.z + 0.046 - k * 0.012], [root.x + 0.04, root.y - 0.012 + k * 0.018, root.z + 0.008]], [0.006, 0.013, 0.006], { seg: 7, rows: 12 }), k % 2 ? hairLight : hairDark);
    }
    return true;
  }
  if (style === "dreads") {
    cap(0.018, undefined, hairDark, 30);
    for (let k = 0; k < 30; k += 1) {
      const row = k % 3;
      const a = 62 + ((k * 236) / 29);
      const high = 58 - row * 18;
      const from = onHead(a, high, 0.012);
      const out = THREE.MathUtils.degToRad(a);
      const low = -0.2 - ((k * 7) % 5) * 0.022;
      const r = 0.222 + (row === 0 ? 0.02 : 0.006);
      const bob = 0.012 * Math.sin(k * 2.1);
      head.add(strand([[from.x, from.y, from.z], [Math.sin(out) * r, 0.03, Math.cos(out) * r - 0.01], [Math.sin(out + bob) * (r + 0.004), low * 0.5, Math.cos(out) * (r - 0.004) - 0.024], [Math.sin(out) * (r - 0.012), low, Math.cos(out) * (r - 0.02) - 0.03]], [0.014, 0.0175, 0.017, 0.011], { seg: 8, rows: 16 }), k % 4 === 1 ? hairLight : hair);
      if (k % 7 === 2) head.add(strand([[Math.sin(out) * r, low * 0.72, Math.cos(out) * r - 0.027], [Math.sin(out) * r, low * 0.72 - 0.024, Math.cos(out) * r - 0.028]], [0.021, 0.021], { seg: 9 }), BRASS, { finish: "gloss" });
    }
    if (!hat) strands(Array.from({ length: 9 }, (_, k) => {
      const a = -56 + k * 14;
      return [[a, 46 - Math.abs(a) * 0.14, 0.004], [a * 1.1, 64, 0.024], [a * 1.7, 84, 0.022]] as P3[];
    }), [0.013, 0.019, 0.014], 0.9);
    return true;
  }
  if (style === "cornrows") {
    cap(0.002, undefined, shaved, 40);
    for (let row = -4; row <= 4; row += 1) {
      const side = row * 0.135;
      // From the forehead over the crown to the neck, in small knots
      const line = curveOf([[0, 46], [0.5, 96], [1, 168]]);
      for (let k = 0; k < 17; k += 1) {
        const t = k / 16;
        const e = THREE.MathUtils.degToRad(line(t));
        const d = new THREE.Vector3(side * (1 + 0.25 * Math.sin(t * Math.PI)), Math.sin(e), Math.cos(e)).normalize();
        const at = onHead(THREE.MathUtils.radToDeg(Math.atan2(d.x, d.z)), THREE.MathUtils.radToDeg(Math.asin(d.y)), 0.009);
        head.add(pillow(0.034, 0.024, 0.034, 0.95, 8), k % 2 ? hairLight : hair, { at });
      }
      const end = onHead(180 - row * 9, 8, 0.012);
      head.add(strand([[end.x, end.y, end.z], [end.x * 1.04, end.y - 0.09, end.z - 0.022], [end.x * 1.02, end.y - 0.19, end.z - 0.014]], [0.013, 0.014, 0.004], { seg: 7, rows: 12 }), row % 2 ? hairLight : hair);
    }
    return true;
  }
  if (style === "braids") {
    cap(0.014, undefined, hair, 26);
    fringe(4, 52, 6, 30, -8, 0.028);
    fringe(-4, -52, 6, 30, 8, 0.028);
    for (const side of [-1, 1]) {
      const root = onHead(side * 112, -8, 0.016);
      for (let k = 0; k < 8; k += 1) {
        const size = 0.92 - k * 0.05;
        const fall = k / 8;
        const at = (across: number, drop: number): P3 => [root.x + side * (0.012 - fall * 0.035) + across, root.y - k * 0.041 - drop, root.z + fall * 0.13];
        for (const half of [-1, 1]) head.add(pillow(0.046 * size, 0.056 * size, 0.046 * size, 0.95, 10), (k + (half > 0 ? 1 : 0)) % 2 ? hair : hairLight, { at: at(half * 0.016 * size, half > 0 ? 0.02 : 0), turn: [0, 0, half * 0.62] });
      }
      const end: P3 = [root.x - side * 0.023, root.y - 0.33, root.z + 0.13];
      head.add(new THREE.TorusGeometry(0.017, 0.009, 8, 14), tone.shirt, { at: end, turn: [Math.PI * 0.5, 0, 0] });
      head.add(strand([end, [end[0], end[1] - 0.03, end[2]], [end[0], end[1] - 0.06, end[2] + 0.006]], [0.013, 0.02, 0.003], { seg: 8 }), hair);
    }
    return true;
  }
  return false;
}

/** Tops beyond the first ten. The torso itself is already there, in shirt colour or in skin for the tank top. */
export function sculptNewTop(body: Sculptor, torso: Profile, config: AvatarConfig, tone: Tones, hang: number): void {
  const style = config.shirtStyle;
  const PI = Math.PI;
  const button = (y: number, a: number, off: number, color: number, size = 0.015): void => void body.add(pillow(size, size, 0.008, 0.8, 8), color, { at: torso.point(y, a, off), turn: [0, a, 0] });
  const both = (shape: THREE.BufferGeometry, color: number): void => void body.add(shape, color).add(mirrored(shape), color);
  const flaps = (color: number, off: number): void => {
    both(torso.patch(1.06, 1.146, (y) => 0.06 + (1.146 - y) * 3.2, (y) => 0.78 + (1.146 - y) * 3.4, off, 0.01, 6, 4), color);
    body.add(torso.patch(1.105, 1.15, 0.7, PI * 2 - 0.7, off, 0.01, 18, 2), color);
  };
  if (style === "tank") {
    // The cloth is there already; neckline front and back show skin, with a trim along the edge
    for (const [back, low] of [[0, 0.985], [PI, 1.02]] as const) {
      const open = (y: number): number => 0.62 * Math.sqrt(ramp(low - 0.002, low + 0.075, y)) + 0.3 * ramp(1.07, 1.125, y);
      body.add(torso.patch(low, 1.135, (y) => back - open(y), (y) => back + open(y), 0.0112, 0.006, 14, 14), tone.skin);
      const rim = Array.from({ length: 21 }, (_, k) => { const t = k / 10 - 1; const y = low + 0.14 * t * t; return torso.point(y, back + Math.sign(t) * open(y), 0.0115); });
      body.add(strand(rim, [0.0065, 0.0065], { seg: 6, rows: 40 }), tone.shirtDark);
    }
    body.add(torso.band(hang - 0.004, hang + 0.012, 0.012, 28), tone.shirtDark);
  } else if (style === "hawaii") {
    body.add(torso.patch(1.02, 1.135, (y) => -0.02 - 0.5 * ramp(1.02, 1.12, y), (y) => 0.02 + 0.5 * ramp(1.02, 1.12, y), 0.0105, 0.004, 6, 6), tone.skin);
    flaps(tone.shirt, 0.02);
    body.add(torso.patch(hang, 1.02, -0.05, 0.05, 0.012, 0.004, 2, 8), tone.shirtDark);
    for (const y of [0.98, 0.9, 0.82, 0.74]) button(y, 0, 0.016, CREAM);
    // Blossoms and leaves all around
    const shades = [CREAM, 0xf5b83a, 0xf08a90];
    for (let k = 1; k < 40; k += 1) {
      const y = 0.7 + ((k * 0.7548777) % 1) * 0.34;
      const a = 0.24 + ((k * 0.5698403) % 1) * (PI * 2 - 0.48);
      if (k % 3 === 2) { body.add(pillow(0.052, 0.02, 0.006, 0.9, 8), 0x8fbf7a, { at: torso.point(y, a, 0.011), turn: [0, a, k] }); continue; }
      const color = shades[k % 3 === 0 ? 0 : 1 + (k % 2)]!;
      for (let p = 0; p < 5; p += 1) {
        const t = (p / 5) * PI * 2 + k;
        body.add(pillow(0.021, 0.021, 0.006, 0.95, 7), color, { at: torso.point(y + Math.sin(t) * 0.0145, a + Math.cos(t) * 0.1, 0.011), turn: [0, a, 0] });
      }
      body.add(pillow(0.012, 0.012, 0.007, 0.95, 6), 0xe8652d, { at: torso.point(y, a, 0.0135), turn: [0, a, 0] });
    }
  } else if (style === "jersey") {
    body.add(torso.patch(1.06, 1.14, (y) => -0.04 - 0.62 * ramp(1.06, 1.13, y), (y) => 0.04 + 0.62 * ramp(1.06, 1.13, y), 0.0115, 0.005, 6, 5), CREAM);
    for (const side of [-1, 1]) body.add(torso.patch(hang, 1.0, side * PI * 0.5 - 0.2, side * PI * 0.5 + 0.2, 0.0115, 0.005, 5, 12), CREAM);
    body.add(torso.band(hang - 0.004, hang + 0.014, 0.012, 28), tone.shirtDark);
    if (!config.artShirt) for (const back of [0, PI]) {
      const [low, high] = back ? [0.8, 1.01] : [0.83, 0.98];
      const wide = back ? 1.2 : 0.85;
      const bar = (y0: number, y1: number, a0: number, a1: number): void => void body.add(torso.patch(y0, y1, back + a0 * wide, back + a1 * wide, 0.0125, 0.005, 3, 5), CREAM);
      // A ten; the angle runs to the left of the figure
      const t = 0.028 * wide;
      bar(low, high, -0.42, -0.28);
      bar(high - t, high, 0.0 - 0.1, 0.4);
      bar(low, low + t, 0.0 - 0.1, 0.4);
      bar(low, high, -0.1, 0.03);
      bar(low, high, 0.27, 0.4);
    }
  } else if (style === "flannel") {
    for (let y = hang + 0.03; y < 1.06; y += 0.075) {
      body.add(torso.band(y, y + 0.026, 0.0098, 28, 2), tone.shirtDark);
      body.add(torso.band(y + 0.045, y + 0.051, 0.0102, 28), CREAM);
    }
    for (let k = 0; k < 12; k += 1) {
      const a = ((k + 0.5) / 12) * PI * 2;
      body.add(torso.patch(hang, 1.07, a - 0.07, a + 0.07, 0.0108, 0.003, 2, 12), tone.shirtDark);
      body.add(torso.patch(hang, 1.07, a + 0.19, a + 0.205, 0.0112, 0.003, 1, 12), CREAM);
    }
    body.add(torso.patch(hang, 1.12, -0.07, 0.07, 0.0145, 0.004, 2, 12), tone.shirt);
    for (const y of [1.05, 0.97, 0.89, 0.81, 0.73]) button(y, 0, 0.018, CREAM);
    both(torso.patch(0.935, 1.0, 0.36, 0.86, 0.0165, 0.006, 5, 3), tone.shirt);
    flaps(tone.shirt, 0.021);
  } else if (style === "puffer") {
    // Quilted in thick rings
    const quilt = (y: number): number => 0.03 + 0.02 * Math.sqrt(Math.abs(Math.sin(((y - hang) / 0.078) * PI)));
    body.add(torso.skin({ from: hang, to: 1.1, seg: 34, rows: 44, off: 0, round: 0.06, wave: quilt }), tone.shirt);
    body.add(torso.band(hang - 0.012, hang + 0.012, 0.03, 30, 2), tone.shirtDark);
    body.add(torso.patch(hang, 1.1, -0.045, 0.045, 0.052, 0.012, 2, 10), tone.shirtDark);
    const ring = (y: number, r: number): P3[] => Array.from({ length: 15 }, (_, k) => { const a = 0.22 + (k / 14) * (PI * 2 - 0.44); return [Math.sin(a) * r, y + 0.01 * Math.cos(a), Math.cos(a) * r * 0.92 - 0.004]; });
    body.add(strand(ring(1.13, 0.107), [0.03, 0.034, 0.03], { seg: 10, rows: 34 }), tone.shirt);
    body.add(strand(ring(1.175, 0.103), [0.025, 0.028, 0.025], { seg: 10, rows: 34 }), tone.shirt);
    body.add(pillow(0.014, 0.034, 0.012, 0.6, 8), BRASS, { at: torso.point(1.07, 0, 0.068), finish: "gloss" });
    for (const side of [-1, 1]) body.add(torso.patch(0.76, 0.83, side * 0.85 - 0.04, side * 0.85 + 0.04, 0.05, 0.008, 2, 4), tone.shirtDark);
  } else if (style === "cardigan") {
    // Open over a light shirt
    const open = curveOf([[0.64, 0.34], [0.9, 0.24], [1.05, 0.5], [1.13, 0.85]]);
    body.add(torso.patch(hang - 0.015, 1.13, open, (y) => PI * 2 - open(y), 0.019, 0.014, 40, 20), tone.shirt);
    both(torso.patch(hang - 0.015, 1.13, (y) => open(y) - 0.03, (y) => open(y) + 0.13, 0.025, 0.01, 3, 16), tone.shirtDark);
    body.add(torso.patch(hang - 0.018, hang + 0.03, 0.42, PI * 2 - 0.42, 0.023, 0.012, 34, 2), tone.shirtDark);
    for (const y of [0.92, 0.83, 0.74]) button(y, open(y) + 0.05, 0.03, 0x7b5438, 0.024);
    both(torso.patch(0.73, 0.83, 0.62, 1.2, 0.025, 0.008, 6, 4), tone.shirtDark);
    for (let k = 0; k < 14; k += 1) { const a = 0.75 + (k / 13) * (PI * 2 - 1.5); body.add(torso.patch(0.86, 1.05, a - 0.018, a + 0.018, 0.0215, 0.004, 1, 8), tone.shirtDark); }
  }
}

/** Free extras of the second collection; false = not one of them. */
export function sculptNewExtra(head: Sculptor, body: Sculptor, torso: Profile, config: AvatarConfig, tone: Tones, bushy: boolean): boolean {
  const kind = config.accessory;
  if (kind === "headband") {
    const strip = (from: number, to: number, off: number): THREE.BufferGeometry => sheet(72, 4, (u, v, lift) => onHead(u * 360 - 180, from + (to - from) * v - 14 * Math.abs(u - 0.5) * 2, (bushy ? 0.052 : 0.032) + (lift ? off : 0)));
    head.add(strip(33, 47, 0.013), tone.shirt).add(strip(38, 42, 0.016), CREAM);
    return true;
  }
  if (kind === "buckethat") {
    const line = (a: number): number => 64 + 8 * ramp(60, 170, Math.abs(a));
    head.add(headShell(line, (_, t) => 0.034 + 0.022 * ramp(0.75, 0.45, t) - 0.034 * ramp(0.42, 0.1, t), { cols: 44, rows: 18 }), tone.shirt);
    const brim = (u: number, v: number, drop: number): THREE.Vector3 => {
      const a = u * 360 - 180;
      const p = onHead(a, 90 - line(a), 0.03);
      const r = Math.hypot(p.x, p.z) + v * 0.058;
      const dir = THREE.MathUtils.degToRad(a);
      return new THREE.Vector3(Math.sin(dir) * r, p.y - v * 0.066 - drop, Math.cos(dir) * r);
    };
    head.add(sheet(48, 8, (u, v, lift) => brim(u, 1 - v, lift ? 0 : 0.01)), tone.shirt);
    head.add(sheet(48, 5, (u, v) => brim(u, v, 0.01)), tone.shirtDark);
    for (const at of [0.35, 0.7]) head.add(sheet(48, 1, (u, v, lift) => brim(u, at + 0.03 - v * 0.03, lift ? -0.0025 : 0.004)), tone.shirtDark);
    return true;
  }
  if (kind === "earrings") {
    for (const side of [-1, 1]) {
      const ear = onHead(side * 93, -3, 0.012);
      head.add(new THREE.TorusGeometry(0.026, 0.0045, 8, 22), BRASS, { at: [ear.x + side * 0.012, ear.y - 0.064, ear.z + 0.004], turn: [0, side * 0.5, 0], finish: "gloss" });
      head.add(pillow(0.012, 0.012, 0.012, 1, 8), BRASS, { at: [ear.x + side * 0.012, ear.y - 0.036, ear.z + 0.004], finish: "gloss" });
    }
    return true;
  }
  if (kind === "bowtie") {
    const silk = config.shirtColor === 0 ? 0x2f9c9c : 0xd9482c;
    const mid = torso.point(1.108, 0, 0.034);
    for (const side of [-1, 1]) {
      body.add(pillow(0.062, 0.05, 0.026, 0.6, 12), silk, { at: [side * 0.04, mid.y, mid.z - 0.004], turn: [0, side * 0.3, side * 0.12] });
      body.add(pillow(0.03, 0.062, 0.022, 0.5, 10), silk, { at: [side * 0.062, mid.y, mid.z - 0.012], turn: [0, side * 0.35, 0] });
    }
    body.add(pillow(0.026, 0.03, 0.03, 0.6, 10), new THREE.Color(silk).multiplyScalar(0.72).getHex(), { at: mid });
    return true;
  }
  return false;
}
