/**
 * Leute in der Stadt und im Park: gleiche Formensprache wie die Spielfigur (`figureBuilder.ts`), aber sparsam.
 * Jeder Körper besteht aus Gelenkteilen; `characterModels.ts` backt daraus Posen, `staffFigure.ts` bewegt sie einzeln.
 * Blickrichtung +z, Füße auf y = 0, Erwachsene ca. 1,5 m.
 */
import * as THREE from "three";
import { EXACT, Profile, Sculptor, curveOf, headPatch, headShell, headSkin, mirrored, onHead, pillow, ramp, sheet, solid, strand, withGrain } from "./figureShapes.ts";

export interface CrowdPalette {
  skin: number;
  hair: number;
  top: number;
  /** Zweite Farbe: Weste, Streifen, Shirt unter der Jacke. */
  top2: number;
  pants: number;
  shoes: number;
  hat: number;
}

export interface CrowdBody {
  /** Breite von Rumpf und Gliedmaßen. */
  wide: number;
  /** Gesamtgröße (Kinder < 0,85). */
  size: number;
  hair: "short" | "long" | "bun" | "pony" | "curly" | "afro" | "mohawk" | "bald";
  top: "tee" | "jacket" | "hoodie" | "dress" | "stripes" | "hivis" | "overalls" | "plaid" | "vest" | "police" | "tailcoat";
  legs: "long" | "shorts" | "skirt";
  hat?: "cap" | "beanie" | "sunhat" | "helmet" | "police" | "ranger" | "tophat";
  /** Werkzeug, das nur in den Arbeits-Posen in der Hand liegt. */
  tool?: "hammer" | "hoe";
  mood?: "angry";
  extra?: ("backpack" | "glasses" | "beard" | "bag" | "toolbelt" | "headphones" | "bedroll")[];
}

export const CROWD = { thigh: 0.31, shin: 0.31, ankle: 0.085, upper: 0.245, fore: 0.225, hipX: 0.077, shoulderX: 0.172, shoulderY: 0.408, headY: 0.55 } as const;
export const isChild = (body: CrowdBody): boolean => body.size < 0.85;
/** Kinder: kürzere Beine und Arme, größerer Kopf. */
export function crowdScale(body: CrowdBody): { legs: number; arms: number; head: number } {
  return isChild(body) ? { legs: 0.86, arms: 0.88, head: 1.04 } : { legs: 1, arms: 1, head: 0.76 };
}

const mixed = (a: number, b: number, k: number): number => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();
const PI = Math.PI;

// Rumpf ab Hüfte (y = 0) nach oben
const TRUNK = new Profile([
  { y: -0.02, rx: 0.157, rz: 0.12, e: 2.3 },
  { y: 0.08, rx: 0.14, rz: 0.1, e: 2.3 },
  { y: 0.2, rx: 0.15, rz: 0.1, e: 2.4 },
  { y: 0.3, rx: 0.166, rz: 0.104, e: 2.2 },
  // Schultern fallen schräg ab wie bei den Spielfiguren
  { y: 0.35, rx: 0.15, rz: 0.09, e: 2 },
  { y: 0.4, rx: 0.076, rz: 0.062 },
]);
const SEAT = new Profile([
  { y: -0.05, rx: 0.085, rz: 0.06 },
  { y: -0.015, rx: 0.13, rz: 0.082, e: 2.3 },
  { y: 0.06, rx: 0.122, rz: 0.076, e: 2.3 },
]);
const tube = (list: [number, number, number, number?][]): Profile => new Profile(list.map(([y, rx, rz, z]) => ({ y, rx, rz, z: z ?? 0 })));
const UPPER = tube([[-0.25, 0.034, 0.036], [-0.12, 0.044, 0.048], [-0.02, 0.046, 0.053], [0.022, 0.018, 0.024]]);
const FORE = tube([[-0.21, 0.025, 0.028], [-0.08, 0.037, 0.038], [0.02, 0.035, 0.037]]);
const THIGH = tube([[-0.33, 0.045, 0.047], [-0.17, 0.058, 0.063], [-0.04, 0.066, 0.078], [0.035, 0.03, 0.034]]);
const SHIN = tube([[-0.29, 0.034, 0.037, -0.004], [-0.12, 0.046, 0.051, -0.008], [0.02, 0.045, 0.048]]);
const HAIRLINE = curveOf([[0, 50], [40, 52], [62, 80], [76, 98], [90, 80], [108, 84], [135, 112], [180, 118]]);

type Line = (azimuth: number) => number;
const round = (x: number, y: number, z: number, sx: number, sy: number, sz: number, cols: number, rows: number): THREE.BufferGeometry => {
  const geo = new THREE.SphereGeometry(1, cols, rows);
  geo.scale(sx, sy, sz).translate(x, y, z);
  return geo;
};

function head(body: CrowdBody, colors: CrowdPalette): THREE.BufferGeometry {
  const s = new Sculptor(new THREE.Group());
  const has = (e: NonNullable<CrowdBody["extra"]>[number]): boolean => body.extra?.includes(e) ?? false;
  const { skin, hair, hat } = colors;
  const base = new THREE.Color(skin);
  const blush = new THREE.Color(mixed(skin, 0xe2604c, 0.5));
  s.add(headSkin((d, color) => {
    color.copy(base).lerp(blush, 0.45 * Math.exp(-((Math.abs(d.x) - 0.62) ** 2 + (d.y + 0.24) ** 2 + (d.z - 0.74) ** 2) / 0.05));
  }), 0);
  const [bridge, tip, left, right] = [onHead(0, 5, 0.001), onHead(0, -9.6, 0.034), onHead(-5.4, -11.5, 0.001), onHead(5.4, -11.5, 0.001)];
  s.add(solid([bridge, tip, right], [[0, 1, 2]]), mixed(skin, 0xffe6c8, 0.14)).add(solid([bridge, left, tip, right], [[0, 1, 2], [1, 3, 2]]), mixed(skin, 0xcf5b43, 0.2));
  const disc = (): THREE.BufferGeometry => new THREE.CircleGeometry(1, 6);
  const cross = body.mood === "angry" ? 1 : 0;
  const brow = mixed(hair, 0x2d2018, 0.35);
  const browUp = cross ? 0 : -1.5;
  for (const side of [-1, 1]) {
    const eye = onHead(side * 19.5, 0, 0.006);
    s.add(disc(), 0x2b1d18, { at: eye, turn: [0, side * 0.07, 0], size: [0.0195, 0.0275, 1] });
    s.add(disc(), 0xfffaf0, { at: [eye.x + 0.006, 0.0095, eye.z + 0.003], size: [0.0055, 0.0065, 1] });
    s.add(strand([onHead(side * 9.5, 19.5 - cross * 5 + browUp, 0.004), onHead(side * 19, 21.6 - cross * 2 + browUp, 0.005), onHead(side * 28, 19 + cross * 5 + browUp, 0.005)], [0.006, 0.0078, 0.003], { seg: 3, rows: 2 }), brow);
    if (body.hair !== "long" && !has("headphones")) s.add(round(...(onHead(side * 93, -3, 0.004).toArray() as [number, number, number]), 0.02, 0.04, 0.027, 6, 4), mixed(skin, 0xcf5b43, 0.1));
  }
  s.add(strand([[-11, -19.4], [-5, -22.8], [5, -22.8], [11, -19.4]].map(([a, e]) => onHead(a!, cross ? -46 - e! : e!, 0.002)), [0.003, 0.0066, 0.003], { seg: 3, rows: 4 }), mixed(skin, 0x9a2f2c, 0.66));
  if (has("beard")) {
    const top = curveOf([[0, -29], [18, -21], [32, -24], [60, -14], [84, 6]]);
    const low = curveOf([[0, -78], [45, -72], [84, -20]]);
    s.add(headPatch(-84, 84, (a) => top(Math.abs(a)), (a) => low(Math.abs(a)), (u, v) => 0.004 + 0.02 * ramp(0, 0.3, v) * ramp(1, 0.7, v) * ramp(0.5, 0.25, Math.abs(u - 0.5)), 12, 4), hair);
    for (const side of [-1, 1]) s.add(strand([onHead(side, -16, 0.008), onHead(side * 19, -20, 0.004)], [0.011, 0.004], { seg: 4, rows: 2 }), hair);
  }

  // Haare: eine Kappe mit gezackter Kante, dazu die Frisur
  const hatted = body.hat !== undefined;
  const zigzag = (deep: number, n: number): Line => (a) => HAIRLINE(Math.abs(a)) + deep * Math.abs(Math.sin((a * n * PI) / 360 + 0.5)) * ramp(75, 45, Math.abs(a));
  const cap = (volume: number, line: Line, color = hair, lumps = 0): void => {
    s.add(headShell(line, (a, t) => 0.006 + (hatted ? Math.min(0.012, volume) : volume * (0.4 + 0.6 * ramp(1.05, 0.7, t))) + (lumps ? lumps * Math.sin(a * 0.105 + t * 2.2) * Math.sin(t * 11 + a * 0.04) : 0), { cols: lumps ? 20 : 16, rows: lumps ? 6 : 4 }), color);
  };
  if (body.hair === "short") {
    cap(0.026, zigzag(7, 9));
    if (!hatted) s.add(strand([onHead(-52, 46, 0.012), onHead(-8, 56, 0.036), onHead(44, 40, 0.016)], [0.014, 0.036, 0.008], { seg: 5, rows: 4 }), mixed(hair, 0xf2b070, 0.08));
  } else if (body.hair === "curly" || body.hair === "afro") {
    const afro = body.hair === "afro" && !hatted;
    cap(afro ? 0.085 : 0.03, (a) => HAIRLINE(Math.abs(a)) + 4, hair, hatted ? 0 : afro ? 0.018 : 0.02);
  } else if (body.hair === "mohawk") {
    cap(0.002, zigzag(0, 1), mixed(hair, skin, 0.35));
    if (!hatted) for (let k = 0; k < 6; k += 1) s.add(strand([onHead(0, 40 + k * 24, 0), onHead(0, 47 + k * 25, 0.095)], [0.034, 0.005], { seg: 5, rows: 2 }), k % 2 ? mixed(hair, 0xf2b070, 0.12) : hair);
  } else if (body.hair !== "bald") {
    cap(body.hair === "long" ? 0.026 : 0.014, zigzag(body.hair === "long" ? 9 : 2, body.hair === "long" ? 10 : 6));
    if (body.hair === "long") {
      const fall = new Profile([{ y: -0.36, rx: 0.17, rz: 0.15, z: -0.05 }, { y: -0.12, rx: 0.185, rz: 0.182, z: -0.026 }, { y: 0.07, rx: 0.177, rz: 0.19, z: -0.01 }]);
      s.add(sheet(12, 3, (u, v, lift) => {
        const a = 1.08 + (PI * 2 - 2.16) * u;
        return fall.point(-0.36 + 0.41 * v, a, (lift ? 0.004 : -0.03) + 0.006 * Math.sin(a * 6));
      }), hair);
    } else if (body.hair === "pony") {
      const root = onHead(180, 32, 0.016);
      s.add(round(root.x, root.y, root.z, 0.038, 0.038, 0.02, 6, 4), hat);
      s.add(strand([[0, root.y, root.z], [0, root.y + 0.012, root.z - 0.065], [0, root.y - 0.09, root.z - 0.1], [0, root.y - 0.26, root.z - 0.07]], [0.026, 0.056, 0.056, 0.006], { seg: 6, rows: 6 }), hair);
    } else {
      const root = hatted ? onHead(180, 0, 0.04) : onHead(180, 64, 0.05);
      s.add(round(root.x, root.y, root.z, 0.08, 0.068, 0.08, 9, 6), mixed(hair, 0xf2b070, 0.06));
    }
  }

  // Kopfbedeckung
  const crown = (line: Line, thick: (a: number, t: number) => number, color: number, cols = 16): void => void s.add(headShell(line, thick, { cols, rows: 4 }), color);
  /** Krempe rundum oder Schirm: Ober- und Unterseite, damit von unten nichts durchscheint. */
  const brim = (from: number, to: number, elevation: Line, reach: Line, droop: number, color: number, cols = 16): void => {
    for (const under of [false, true]) {
      s.add(sheet(cols, 1, (u, v) => {
        const a = from + (to - from) * u;
        const p = onHead(a, elevation(a), 0.018);
        const k = (under ? v : 1 - v) * reach(a);
        const flat = Math.hypot(p.x, p.z);
        return p.set(p.x * (1 + k / flat), p.y - k * droop - (under ? 0.012 : 0), p.z * (1 + k / flat));
      }, false), under ? mixed(color, 0x1a1210, 0.3) : color);
    }
  };
  if (body.hat === "cap" || body.hat === "police") {
    const line: Line = (a) => 62 + 10 * ramp(60, 170, Math.abs(a));
    const high = body.hat === "police" ? 0.03 : 0;
    crown(line, (_, t) => 0.026 + high * ramp(0.95, 0.6, t) + 0.006 * Math.sin(t * PI), hat);
    if (high) s.add(sheet(16, 1, (u, v) => onHead(u * 360 - 180, 90 - line(u * 360 - 180) + v * 9, 0.034), false), 0xe4ebf2);
    brim(-60, 60, (a) => 90 - line(a), (a) => 0.125 * Math.cos((a / 60) * 1.25) ** 0.6, 0.25, high ? 0x17161c : mixed(hat, 0x2a1626, 0.3), 8);
    if (high) s.add(round(...(onHead(0, 41, 0.055).toArray() as [number, number, number]), 0.028, 0.03, 0.012, 6, 4), 0xf2c94c);
  } else if (body.hat === "beanie") {
    const line: Line = (a) => 60 + 24 * ramp(40, 150, Math.abs(a));
    crown(line, (_, t) => 0.036 + 0.05 * ramp(0.75, 0, t), hat);
    s.add(sheet(16, 2, (u, v, lift) => onHead(u * 360 - 180, 90 - line(u * 360 - 180) + v * 16, lift ? 0.042 + 0.008 * Math.sin(v * PI) : 0.02)), mixed(hat, 0x2a1626, 0.3));
    s.add(round(0, 0.3, -0.012, 0.055, 0.052, 0.055, 7, 5), 0xf4f0e4);
  } else if (body.hat === "sunhat" || body.hat === "ranger") {
    const line: Line = (a) => 64 + 6 * ramp(60, 170, Math.abs(a));
    crown(line, (a, t) => 0.032 + (body.hat === "ranger" ? 0.03 * ramp(0.95, 0.5, t) - 0.03 * ramp(0.4, 0, t) * Math.abs(Math.cos((a * PI) / 180)) : 0.012 * Math.sin(t * PI)), hat);
    brim(-180, 180, (a) => 90 - line(a), () => 0.165, 0.2, hat, 16);
    s.add(sheet(16, 1, (u, v) => onHead(u * 360 - 180, 90 - line(u * 360 - 180) + v * 11, 0.044), false), body.hat === "ranger" ? 0x3b2a1c : colors.top2);
  } else if (body.hat === "helmet") {
    const line: Line = () => 66;
    crown(line, (_, t) => 0.05 + 0.004 * Math.sin(t * PI), hat, 16);
    s.add(strand([55, 90, 125].map((e) => onHead(0, e, 0.054)), [0.012, 0.02, 0.012], { seg: 4, rows: 4 }), mixed(hat, 0xffffff, 0.25));
    brim(-180, 180, () => 24, (a) => 0.045 + 0.04 * ramp(80, 20, Math.abs(a)), 0.18, hat, 16);
  } else if (body.hat === "tophat") {
    const pipe = new Profile([{ y: 0.1, rx: 0.176, rz: 0.19 }, { y: 0.22, rx: 0.158, rz: 0.168 }, { y: 0.4, rx: 0.172, rz: 0.184 }]);
    s.add(pipe.skin({ seg: 18, rows: 2, round: 0.05 }), hat);
    s.add(pipe.band(0.13, 0.18, 0.006, 18, 1), colors.top2);
    brim(-180, 180, () => 33, () => 0.105, -0.05, hat, 16);
  }
  if (has("glasses")) {
    for (const side of [-1, 1]) {
      s.add(new THREE.TorusGeometry(0.044, 0.0075, 3, 8), 0x2f2622, { at: [side * 0.057, 0, 0.176], turn: [0, side * 0.12, 0] });
      s.add(strand([[side * 0.1, 0.008, 0.166], [side * 0.172, 0.006, 0]], [0.006, 0.005], { seg: 3, rows: 1 }), 0x2f2622);
    }
    s.add(strand([[-0.016, 0.008, 0.18], [0.016, 0.008, 0.18]], [0.006, 0.006], { seg: 3, rows: 1 }), 0x2f2622);
  }
  if (has("headphones")) {
    s.add(strand([-90, -45, 0, 45, 90].map((a) => onHead(a < 0 ? -90 : 90, 90 - Math.abs(a), 0.045)), [0.016, 0.017, 0.016], { seg: 4, rows: 8 }), 0x2f2b33);
    for (const side of [-1, 1]) s.add(round(side * 0.185, 0, -0.005, 0.034, 0.062, 0.056, 8, 5), colors.top2);
  }
  return s.merge()!;
}

function trunk(body: CrowdBody, colors: CrowdPalette): THREE.BufferGeometry {
  const s = new Sculptor(new THREE.Group());
  const { top, top2, pants, hat } = colors;
  const has = (e: NonNullable<CrowdBody["extra"]>[number]): boolean => body.extra?.includes(e) ?? false;
  const dark = mixed(top, 0x2a1626, 0.34);
  const cream = 0xf7f0e0;
  const coat = body.top === "jacket" || body.top === "tailcoat";
  s.add(tube([[0.37, 0.058, 0.054], [0.45, 0.043, 0.045]]).skin({ seg: 7, rows: 1, round: 0.1 }), colors.skin);
  s.add(TRUNK.skin({ from: body.legs === "skirt" ? 0 : -0.03, to: 0.397, seg: 12, rows: 5, off: 0.004, round: 0.12 }), coat ? (body.top === "tailcoat" ? cream : top2) : top);
  for (const side of [-1, 1]) s.add(strand([[side * 0.055, 0.378, -0.002], [side * 0.115, 0.352, 0], [side * 0.165, 0.33, 0]], [0.022, 0.037, 0.04], { seg: 5, rows: 2 }), top);
  const collar = (color: number, thick = 0.011): void => {
    const ring = new THREE.TorusGeometry(0.074, thick, 4, 12);
    ring.scale(1, 0.86, 1).rotateX(PI * 0.5 - 0.12).translate(0, 0.4, 0);
    s.add(ring, color);
  };
  const both = (geo: () => THREE.BufferGeometry, color: number): void => void s.add(geo(), color).add(mirrored(geo()), color);
  const belt = (): void => {
    s.add(TRUNK.band(-0.012, 0.014, 0.009, 12, 1), 0x3a2c26);
    s.add(TRUNK.patch(-0.016, 0.018, -0.17, 0.17, 0.014, 0.008, 1, 1), 0xe8b13d);
  };
  const shell = (color: number, gap: Line, low: number, off: number): void => void s.add(TRUNK.patch(low, 0.39, gap, (y) => PI * 2 - gap(y), off, 0.014, 12, 4), color);

  if (body.top === "tee") {
    collar(dark);
    s.add(TRUNK.patch(0.235, 0.29, 0.34, 0.86, 0.011, 0.006, 1, 1), top2);
  } else if (body.top === "stripes") {
    collar(top2);
    for (let k = 0; k < 4; k += 1) s.add(TRUNK.band(0.01 + k * 0.088, 0.048 + k * 0.088, 0.0065, 12, 1), top2);
  } else if (coat) {
    const tail = body.top === "tailcoat";
    if (tail) {
      shell(top2, (y) => 0.12 + 0.5 * ramp(0.2, 0.36, y), 0.0, 0.01);
      both(() => pillow(0.05, 0.036, 0.022, 0.8, 6).translate(0.026, 0.375, 0.1), top2);
      both(() => sheet(3, 2, (u, v, lift) => new THREE.Vector3(0.015 + u * 0.1, -0.34 + v * 0.36, -0.1 - (1 - v) * 0.05 - (lift ? 0.012 : 0))), dark);
    }
    const open: Line = (y) => (tail ? 0.45 : 0.3) + 0.45 * ramp(0.2, 0.36, y);
    shell(top, open, tail ? 0.02 : body.legs === "skirt" ? 0.07 : -0.03, tail ? 0.02 : 0.014);
    both(() => TRUNK.patch(0.2, 0.385, (y) => open(y) - 0.04, (y) => open(y) + 0.36 * ramp(0.2, 0.31, y), tail ? 0.026 : 0.021, 0.008, 2, 3), dark);
    if (!tail && body.legs !== "skirt") belt();
  } else if (body.top === "hoodie") {
    const roll = Array.from({ length: 7 }, (_, k) => {
      const a = -2.6 + (k / 6) * 5.2;
      const back = (1 - Math.cos(a)) * 0.5;
      return new THREE.Vector3(Math.sin(a) * 0.084, 0.398 + back * 0.03, Math.cos(a) * 0.072 - back * 0.03);
    });
    s.add(strand(roll, [0.016, 0.034, 0.016], { seg: 5, rows: 9 }), top);
    s.add(round(0, 0.34, -0.112, 0.085, 0.08, 0.042, 8, 5), dark);
    s.add(TRUNK.patch(0.05, 0.15, (y) => -0.9 + (y - 0.05) * 3, (y) => 0.9 - (y - 0.05) * 3, 0.018, 0.014, 4, 1), dark);
    s.add(TRUNK.band(-0.036, 0.0, 0.009, 12, 1), dark);
    for (const side of [-1, 1]) s.add(strand([TRUNK.point(0.37, side * 0.34, 0.02), TRUNK.point(0.26, side * 0.26, 0.012)], [0.006, 0.006], { seg: 3, rows: 1 }), cream);
  } else if (body.top === "dress") {
    collar(cream);
    s.add(TRUNK.band(0.035, 0.07, 0.009, 12, 1), top2);
  } else if (body.top === "hivis" || body.top === "vest") {
    const vest = body.top === "vest";
    collar(dark);
    shell(vest ? top2 : top, (y) => 0.1 + 0.55 * ramp(0.26, 0.38, y), -0.03, 0.014);
    if (vest) {
      both(() => TRUNK.patch(0.2, 0.25, 0.4, 0.95, 0.021, 0.008, 1, 1), mixed(top2, 0x1a1210, 0.25));
      s.add(round(...(TRUNK.point(0.29, 0.5, 0.017).toArray() as [number, number, number]), 0.018, 0.018, 0.008, 6, 3), 0xf4cc44);
      belt();
    } else {
      for (const y of [0.06, 0.16]) s.add(TRUNK.band(y, y + 0.032, 0.0165, 12, 1), 0xeef3f4);
      both(() => TRUNK.patch(0.19, 0.35, 0.7, 0.95, 0.0165, 0.004, 1, 2), 0xeef3f4);
    }
  } else if (body.top === "police") {
    collar(dark);
    s.add(TRUNK.patch(0.27, 0.392, (y) => -0.42 * ramp(0.26, 0.39, y) - 0.05, (y) => 0.42 * ramp(0.26, 0.39, y) + 0.05, 0.009, 0.008, 2, 3), 0xdbe7f2);
    s.add(TRUNK.patch(0.2, 0.39, -0.09, 0.09, 0.012, 0.006, 1, 2), 0x17161c);
    s.add(round(...(TRUNK.point(0.27, 0.62, 0.008).toArray() as [number, number, number]), 0.02, 0.022, 0.008, 6, 3), 0xf2c94c);
    s.add(TRUNK.patch(0.255, 0.295, -0.95, -0.42, 0.01, 0.006, 1, 1), 0xe5f05c);
    both(() => pillow(0.07, 0.014, 0.05, 0.6, 6).rotateZ(-0.32).translate(0.128, 0.385, 0), 0xe4ebf2);
    belt();
    s.add(pillow(0.045, 0.09, 0.05, 0.5, 6), 0x22252b, { at: TRUNK.point(0.0, -1.35, 0.02) });
  } else if (body.top === "overalls") {
    collar(dark);
    s.add(TRUNK.band(-0.035, 0.05, 0.008, 12, 1), pants);
    s.add(TRUNK.patch(0.03, 0.27, (y) => -0.95 + 0.32 * ramp(0.05, 0.22, y), (y) => 0.95 - 0.32 * ramp(0.05, 0.22, y), 0.013, 0.01, 6, 3), pants);
    s.add(TRUNK.patch(0.15, 0.22, -0.3, 0.3, 0.018, 0.006, 2, 1), top2);
    for (const side of [-1, 1]) {
      s.add(strand(([[0.25, 0.52], [0.355, 0.75], [0.385, 1.57], [0.35, 2.4], [0.08, 2.9]] as const).map(([y, a]) => TRUNK.point(y, side * a, 0.014)), [0.02, 0.02], { flat: 0.45, seg: 4, rows: 8 }), pants);
      s.add(round(...(TRUNK.point(0.25, side * 0.52, 0.022).toArray() as [number, number, number]), 0.014, 0.014, 0.008, 5, 3), 0xe8b13d);
    }
  } else if (body.top === "plaid") {
    collar(dark);
    for (let k = 0; k < 3; k += 1) s.add(TRUNK.band(0.045 + k * 0.105, 0.062 + k * 0.105, 0.0065, 12, 1), top2);
    for (const a of [-0.62, 0.62, 2.4, 3.88]) s.add(TRUNK.patch(-0.02, 0.36, a - 0.065, a + 0.065, 0.0085, 0.004, 1, 4), top2);
    s.add(TRUNK.patch(-0.02, 0.39, -0.05, 0.05, 0.01, 0.005, 1, 4), dark);
    belt();
  }
  if (has("backpack") || has("bedroll")) {
    s.add(pillow(0.25, 0.3, 0.13, 0.5, 10), hat, { at: [0, 0.2, -0.16] });
    s.add(pillow(0.17, 0.12, 0.06, 0.5, 6), mixed(hat, 0x1a1210, 0.3), { at: [0, 0.14, -0.232] });
    for (const side of [-1, 1]) s.add(strand(([[0.385, 1.9], [0.375, 1.0], [0.26, 0.72], [0.1, 1.5]] as const).map(([y, a]) => TRUNK.point(y, side * a, 0.02)), [0.018, 0.018], { flat: 0.5, seg: 4, rows: 6 }), mixed(hat, 0x1a1210, 0.3));
    if (has("bedroll")) s.add(strand([[-0.13, 0.385, -0.16], [0.13, 0.385, -0.16]], [0.045, 0.045], { seg: 8, rows: 1 }), 0xd8c494);
  }
  if (has("toolbelt")) {
    for (const side of [-1, 1]) s.add(pillow(0.055, 0.1, 0.085, 0.5, 6), 0x7c5838, { at: TRUNK.point(-0.02, side * 1.25, 0.026) });
    s.add(strand([[0.17, 0.02, 0.05], [0.172, -0.13, 0.055]], [0.012, 0.01], { seg: 4, rows: 1 }), 0x8e969c);
  }
  return s.merge()!;
}

function foot(colors: CrowdPalette): THREE.BufferGeometry {
  const { shoes } = colors;
  const lying = new Profile([{ y: -0.07, rx: 0.036, rz: 0.07 }, { y: -0.02, rx: 0.046, rz: 0.092 }, { y: 0.06, rx: 0.049, rz: 0.062 }, { y: 0.135, rx: 0.036, rz: 0.04 }]);
  const geo = lying.skin({ seg: 8, rows: 4, round: 0.4 });
  const position = geo.getAttribute("position") as THREE.BufferAttribute;
  const color = new Float32Array(position.count * 3);
  const upper = new THREE.Color(shoes);
  const sole = new THREE.Color(mixed(shoes, 0xf3ead9, new THREE.Color(shoes).getHSL({ h: 0, s: 0, l: 0 }).l < 0.6 ? 0.75 : 0).valueOf());
  for (let i = 0; i < position.count; i += 1) {
    const z = position.getZ(i);
    (z <= 0.005 ? sole : upper).toArray(color, i * 3);
    // unter dem Knöchel (y = 0 am Gelenk) liegt die Sohle auf -ankle
    position.setXYZ(i, position.getX(i) * (z <= 0.005 ? 1.06 : 1), Math.max(0, z) - CROWD.ankle, position.getY(i));
  }
  const index = geo.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    index.setX(i, index.getX(i + 1));
    index.setX(i + 1, a);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geo.computeVertexNormals();
  return geo;
}

function hand(s: Sculptor, side: number, skin: number): void {
  const y = -CROWD.fore;
  s.add(round(0, y - 0.032, 0.002, 0.02, 0.05, 0.036, 5, 4), skin);
  s.add(strand([[-side * 0.006, y - 0.008, 0.024], [-side * 0.014, y - 0.056, 0.046]], [0.014, 0.01], { seg: 4, rows: 1 }), skin);
}

export interface CrowdJoints {
  seat: THREE.BufferGeometry;
  trunk: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  skirt: THREE.BufferGeometry | null;
  /** Je links, rechts. */
  thigh: [THREE.BufferGeometry, THREE.BufferGeometry];
  shin: [THREE.BufferGeometry, THREE.BufferGeometry];
  foot: [THREE.BufferGeometry, THREE.BufferGeometry];
  upper: [THREE.BufferGeometry, THREE.BufferGeometry];
  fore: [THREE.BufferGeometry, THREE.BufferGeometry];
  tool: THREE.BufferGeometry | null;
}

/** Alle Gelenkteile eines Körpers in seinen Farben. Aufbau hängt nur am Körper, nicht an den Farben. */
export function crowdJoints(body: CrowdBody, colors: CrowdPalette): CrowdJoints {
  return withGrain(EXACT, () => {
    const { skin, top, pants } = colors;
    const w = body.wide;
    const k = crowdScale(body);
    const pair = (make: (s: Sculptor, side: -1 | 1) => void): [THREE.BufferGeometry, THREE.BufferGeometry] =>
      ([-1, 1] as const).map((side) => {
        const s = new Sculptor(new THREE.Group());
        make(s, side);
        return s.merge()!;
      }) as [THREE.BufferGeometry, THREE.BufferGeometry];
    const short = body.top === "tee" || body.top === "stripes" || body.top === "dress" || body.top === "overalls" || body.top === "vest";
    const bare = body.legs !== "long";
    const limb = (profile: Profile, color: number, off = 0): [THREE.BufferGeometry, number] => [profile.skin({ seg: 7, rows: 2, off }), color];
    const thigh = pair((s) => s.add(body.legs === "skirt" ? THIGH.skin({ to: -0.06, seg: 7, rows: 2, off: -0.004 }) : THIGH.skin({ seg: 7, rows: 2, off: 0.003 }), body.legs === "skirt" ? skin : pants));
    const shin = pair((s) => {
      s.add(...limb(SHIN, bare ? skin : pants, bare ? 0 : 0.009));
      if (body.legs === "skirt") s.add(SHIN.band(-0.29, -0.21, 0.007, 7, 1), 0xf7f0e0);
    });
    const upper = pair((s) => {
      s.add(...(short ? [UPPER.skin({ to: -0.03 }), skin] as const : limb(UPPER, top, 0.006)));
      if (short) s.add(UPPER.skin({ from: -0.115, seg: 7, rows: 2, off: 0.01, round: 0.05 }), top);
    });
    const fore = pair((s, side) => {
      s.add(...limb(FORE, short ? skin : top, short ? 0 : 0.008));
      hand(s, side, body.top === "tailcoat" ? 0xf8f6f0 : skin);
      if (side === 1 && body.extra?.includes("bag")) {
        const y = -CROWD.fore - 0.07;
        s.add(pillow(0.06, 0.13, 0.16, 0.5, 6), colors.hat, { at: [0.012, y - 0.1, 0] });
        s.add(strand([[0.01, y - 0.05, -0.05], [0.004, y + 0.012, 0], [0.01, y - 0.05, 0.05]], [0.007, 0.007], { seg: 3, rows: 4 }), 0x3a2c26);
      }
    });
    const seat = new Sculptor(new THREE.Group()).add(SEAT.skin({ seg: 12, rows: 1, off: 0.002 }), body.legs === "skirt" && body.top === "dress" ? top : pants).merge()!;
    let skirt: THREE.BufferGeometry | null = null;
    if (body.legs === "skirt") {
      const long = body.top === "dress" ? 0.27 : 0.22;
      const flare = new Profile([{ y: -long, rx: 0.228, rz: 0.184 }, { y: -long * 0.5, rx: 0.186, rz: 0.142 }, { y: 0, rx: 0.156, rz: 0.112 }, { y: 0.05, rx: 0.142, rz: 0.099 }]);
      skirt = new Sculptor(new THREE.Group())
        .add(sheet(16, 2, (u, v, lift) => flare.point(-long + (long + 0.05) * v, u * PI * 2, (lift ? 0.004 : -0.004) + 0.009 * Math.cos(u * PI * 16) * (1 - v))), body.top === "dress" ? top : pants)
        .merge()!;
    }
    let tool: THREE.BufferGeometry | null = null;
    if (body.tool) {
      const hoe = body.tool === "hoe";
      const long = hoe ? 0.72 : 0.26;
      tool = new Sculptor(new THREE.Group())
        .add(strand([[0, 0.08, 0], [0, -long, 0]], [0.017, 0.017], { seg: 5, rows: 1 }), 0x9a6238)
        .add(pillow(hoe ? 0.15 : 0.055, hoe ? 0.03 : 0.055, hoe ? 0.1 : 0.14, 0.35, 8), 0x9aa3a8, { at: [0, -long, hoe ? 0.035 : 0.01] })
        .merge()!;
    }
    const joints: CrowdJoints = { seat, trunk: trunk(body, colors), head: head(body, colors), skirt, thigh, shin, foot: [foot(colors), foot(colors)], upper, fore, tool };
    joints.head.scale(k.head, k.head, k.head);
    for (const geo of [seat, joints.trunk, skirt]) geo?.scale(w, geo === joints.trunk ? 1.13 : 1, 0.5 + w * 0.5);
    const thick = 0.35 + w * 0.65;
    for (const geo of [...thigh, ...shin]) geo.scale(thick, k.legs, thick);
    for (const geo of [...upper, ...fore]) geo.scale(thick, k.arms, thick);
    return joints;
  });
}
