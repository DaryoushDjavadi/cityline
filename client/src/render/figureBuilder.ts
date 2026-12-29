/** Spieler und Bewohner als geformte Figuren (~1,57 m, Füße auf y = 0). Formen: `figureShapes.ts`, Regeln: docs/STYLE.md §5. */
import * as THREE from "three";
import { AVATAR_HAIR_COLORS, AVATAR_PANTS_COLORS, AVATAR_SHIRT_COLORS, AVATAR_SKINS, type AvatarConfig } from "../ui/avatarConfig.ts";
import { printMaterial } from "./artTextures.ts";
import { Profile, Sculptor, curveOf, headDir, headPatch, headPoint, headShell, headSkin, mirrored, onHead, pillow, ramp, sheet, strand, withGrain } from "./figureShapes.ts";
import { sculptNewExtra, sculptNewHair, sculptNewTop } from "./moreWear.ts";

/** Joint heights of the rig (avatar units, feet at y = 0). */
export const RIDER_JOINTS = {
  hipsY: 0.6,
  spineY: 0.72,
  hipX: 0.09,
  hipY: 0.56,
  shoulderX: 0.2,
  shoulderY: 1.075,
  ankleY: 0.09,
  thigh: 0.24,
  shin: 0.24,
  upperArm: 0.21,
  forearm: 0.21,
} as const;

const J = RIDER_JOINTS;
const mixed = (a: number, b: number, k: number): number => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();

export const TORSO = new Profile([
  { y: 0.6, rx: 0.158, rz: 0.108, e: 2.2 },
  { y: 0.68, rx: 0.16, rz: 0.108, e: 2.3 },
  { y: 0.79, rx: 0.147, rz: 0.102, e: 2.3 },
  { y: 0.91, rx: 0.166, rz: 0.116, e: 2.3, z: 0.004 },
  { y: 0.99, rx: 0.18, rz: 0.118, e: 2.2, z: 0.004 },
  { y: 1.045, rx: 0.182, rz: 0.108, e: 2.1 },
  // Schultern fallen vom Hals schräg ab, sonst sitzt der Kopf auf einem Kasten
  { y: 1.085, rx: 0.15, rz: 0.092, e: 2, z: -0.004 },
  { y: 1.118, rx: 0.104, rz: 0.077, z: -0.006 },
  { y: 1.16, rx: 0.066, rz: 0.062, z: -0.006 },
]);
const PELVIS = new Profile([
  { y: 0.54, rx: 0.08, rz: 0.07 },
  { y: 0.58, rx: 0.148, rz: 0.096, e: 2.2 },
  { y: 0.64, rx: 0.163, rz: 0.106, e: 2.3 },
  { y: 0.72, rx: 0.154, rz: 0.105, e: 2.3 },
]);
const NECK = new Profile([
  { y: 1.12, rx: 0.074, rz: 0.066, z: -0.006 },
  { y: 1.17, rx: 0.056, rz: 0.055, z: -0.004 },
  { y: 1.24, rx: 0.054, rz: 0.056, z: 0 },
]);

const profileOf = (list: [number, number, number, number?][]): Profile => new Profile(list.map(([y, rx, rz, z]) => ({ y, rx, rz, z: z ?? 0 })));
// Glieder laufen über das Gelenk hinaus und werden dort schmaler: so bleibt Knie und Ellbogen auch gebeugt geschlossen.
const THIGH_SKIN = profileOf([[-0.265, 0.042, 0.044], [-0.23, 0.05, 0.053], [-0.14, 0.062, 0.066], [-0.03, 0.074, 0.08], [0.04, 0.07, 0.082], [0.09, 0.05, 0.06]]);
const SHIN_SKIN = profileOf([[-0.24, 0.031, 0.035, -0.004], [-0.17, 0.036, 0.042, -0.008], [-0.085, 0.049, 0.054, -0.01], [-0.01, 0.05, 0.053], [0.035, 0.042, 0.045]]);
export const THIGH_CLOTH = profileOf([[-0.265, 0.058, 0.06], [-0.22, 0.067, 0.071], [-0.12, 0.076, 0.082], [-0.01, 0.083, 0.095], [0.05, 0.076, 0.097], [0.1, 0.05, 0.08]]);
export const SHIN_CLOTH = profileOf([[-0.215, 0.061, 0.067, -0.002], [-0.12, 0.06, 0.067, -0.004], [-0.01, 0.067, 0.071], [0.035, 0.058, 0.062]]);
const UPPER_SKIN = profileOf([[-0.25, 0.029, 0.031], [-0.224, 0.0385, 0.0405], [-0.2, 0.041, 0.043], [-0.1, 0.046, 0.05], [-0.03, 0.045, 0.05], [0.005, 0.02, 0.024]]);
const FORE_SKIN = profileOf([[-0.224, 0.0195, 0.0255], [-0.2, 0.0235, 0.0285], [-0.14, 0.032, 0.035], [-0.06, 0.0415, 0.0425], [-0.01, 0.041, 0.043], [0.014, 0.0385, 0.0405], [0.04, 0.029, 0.031]]);
const UPPER_CLOTH = profileOf([[-0.235, 0.042, 0.045], [-0.2, 0.05, 0.053], [-0.1, 0.055, 0.06], [-0.03, 0.057, 0.063], [-0.004, 0.051, 0.058], [0.013, 0.037, 0.045], [0.023, 0.014, 0.018]]);
export const FORE_CLOTH = profileOf([[-0.18, 0.039, 0.043], [-0.08, 0.049, 0.05], [-0.01, 0.0505, 0.053], [0.03, 0.043, 0.046]]);
const SLEEVE = profileOf([[-0.115, 0.062, 0.068], [-0.035, 0.058, 0.065], [-0.004, 0.051, 0.059], [0.013, 0.037, 0.046], [0.023, 0.014, 0.018]]);

/** Ring um den Hals: Bündchen, Rollkragen. */
const neckRing = (y: number, r: number, thick: number, flat = 1): THREE.BufferGeometry => {
  const geo = new THREE.TorusGeometry(1, thick / r, 8, 26);
  geo.scale(r, r * 0.86, r * flat).rotateX(Math.PI * 0.5 - 0.12).translate(0, y, -0.006);
  return geo;
};

const SHORT_SLEEVE = new Set(["tee", "striped", "polo", "overalls", "hivis", "dress", "hawaii", "jersey"]);
const HATS = new Set(["cap", "beanie", "sunhat", "tophat", "crown", "cowboy", "helm", "viking", "buckethat"]);
const NEW_TOPS = new Set(["tank", "hawaii", "jersey", "flannel", "puffer", "cardigan"]);
/** Bell-bottoms. */
const SHIN_WIDE = profileOf([[-0.235, 0.1, 0.112, 0.004], [-0.12, 0.079, 0.088], [-0.01, 0.068, 0.073], [0.035, 0.058, 0.062]]);

export interface Tones {
  skin: number;
  skinWarm: number;
  hair: number;
  hairDark: number;
  hairLight: number;
  brow: number;
  shirt: number;
  shirtDark: number;
  pants: number;
  pantsDark: number;
}
const LEATHER = 0x3a2c26;
const SOLE = 0xf3ead9;
const CREAM = 0xfaf3e4;
const BRASS = 0xe8b13d;

/** Fuß als liegender Querschnitt: z nach vorn, unten flach auf der Sohle. */
function shoeShape(rings: [number, number, number][], floor: number, grow = 0): THREE.BufferGeometry {
  const lying = new Profile(rings.map(([z, half, height]) => ({ y: z, rx: half + grow, rz: height - floor + grow, e: 2.3 })));
  const geo = lying.skin({ seg: 20, rows: 16, round: 0.35 });
  const position = geo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i += 1) position.setXYZ(i, position.getX(i), floor + Math.max(0, position.getZ(i)), position.getY(i));
  const index = geo.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    index.setX(i, index.getX(i + 1));
    index.setX(i + 1, a);
  }
  geo.computeVertexNormals();
  return geo;
}
const SHOE: [number, number, number][] = [[-0.074, 0.034, 0.078], [-0.045, 0.046, 0.095], [0.005, 0.047, 0.094], [0.055, 0.052, 0.07], [0.105, 0.054, 0.054], [0.142, 0.042, 0.045]];
const FOOT: [number, number, number][] = [[-0.062, 0.03, 0.072], [-0.03, 0.036, 0.09], [0.01, 0.036, 0.082], [0.06, 0.043, 0.055], [0.105, 0.045, 0.043], [0.13, 0.036, 0.036]];

function sculptFoot(s: Sculptor, style: string, tone: Tones, tucked: boolean): void {
  const sole = (rings: [number, number, number][], color: number, high: number): void => {
    s.add(shoeShape(rings.map(([z, half]) => [z * 1.03 + 0.002, half + 0.005, high] as [number, number, number]), 0.002), color);
  };
  if (style === "sandals") {
    s.add(shoeShape(FOOT, 0.02), tone.skin);
    sole(FOOT, LEATHER, 0.026);
    for (const [z, half, high] of [[0.075, 0.046, 0.054], [0.01, 0.039, 0.086]] as const) {
      s.add(strand([[-half, 0.022, z], [-half * 0.8, high * 0.8, z], [0, high + 0.004, z], [half * 0.8, high * 0.8, z], [half, 0.022, z]], [0.012, 0.012], { flat: 0.4 }), LEATHER);
    }
    for (let k = 0; k < 5; k += 1) s.add(pillow(0.016, 0.014, 0.02, 0.9, 8), tone.skinWarm, { at: [-0.03 + k * 0.015, 0.033, 0.127 - Math.abs(k - 1.5) * 0.006] });
    return;
  }
  if (style === "boots") {
    s.add(shoeShape(SHOE, 0.016, 0.004), 0x5a3b28);
    sole(SHOE, 0x2b211c, 0.03);
    // Lange Hosen stecken im Schaft
    const shaft = tucked
      ? profileOf([[0.07, 0.052, 0.058, -0.022], [0.105, 0.071, 0.077, -0.012], [0.205, 0.077, 0.084, -0.006]])
      : profileOf([[0.07, 0.049, 0.054, -0.024], [0.13, 0.049, 0.055, -0.014], [0.205, 0.056, 0.061, -0.01]]);
    s.add(shaft.skin({ seg: 18, rows: 6, round: 0.1 }), 0x5a3b28);
    s.add(shaft.band(0.186, 0.21, 0.006, 18, 2), 0x7b5438);
    for (let k = 0; k < 4; k += 1) s.add(strand([[-0.022, 0.1 + k * 0.024, 0.036], [0, 0.104 + k * 0.024, 0.044], [0.022, 0.1 + k * 0.024, 0.036]], [0.0035, 0.0035], { seg: 5 }), 0xd9b98a);
    return;
  }
  if (style === "bunny") {
    // Slippers with ears
    const fur = 0xf6ebd9;
    s.add(shoeShape(SHOE.map(([z, a, b]) => [z * 1.06, a + 0.01, b + 0.012] as [number, number, number]), 0.012), fur);
    sole(SHOE, 0xe0a49a, 0.024);
    for (const side of [-1, 1]) {
      s.add(strand([[side * 0.018, 0.068, 0.1], [side * 0.036, 0.112, 0.108], [side * 0.066, 0.118, 0.112], [side * 0.086, 0.088, 0.112]], [0.011, 0.016, 0.017, 0.007], { flat: 0.6, seg: 8 }), fur);
      s.add(strand([[side * 0.034, 0.107, 0.118], [side * 0.064, 0.112, 0.123], [side * 0.082, 0.09, 0.121]], [0.004, 0.009, 0.003], { flat: 0.5, seg: 6 }), 0xe8938e);
      s.add(pillow(0.012, 0.014, 0.01, 1, 8), 0x2a1c16, { at: [side * 0.019, 0.07, 0.127], finish: "gloss" });
    }
    s.add(pillow(0.014, 0.01, 0.01, 1, 8), 0xd9655c, { at: [0, 0.056, 0.146] });
    return;
  }
  if (style === "hightops") {
    const shaft = profileOf([[0.06, 0.05, 0.056, -0.022], [0.1, 0.05, 0.056, -0.018], [0.15, 0.053, 0.058, -0.012]]);
    s.add(shaft.skin({ seg: 18, rows: 5, round: 0.15 }), tone.shirt);
    s.add(shaft.band(0.138, 0.152, 0.004, 18), CREAM);
    s.add(shoeShape(SHOE, 0.018), tone.shirt);
    s.add(shoeShape(SHOE.filter(([z]) => z > 0.05), 0.02, 0.002), CREAM);
    sole(SHOE, CREAM, 0.034);
    for (const side of [-1, 1]) s.add(pillow(0.008, 0.034, 0.034, 0.95, 12), CREAM, { at: [side * 0.05, 0.108, -0.016] });
    for (let k = 0; k < 4; k += 1) s.add(strand([[-0.02, 0.086 + k * 0.016, 0.047 - k * 0.006], [0, 0.092 + k * 0.016, 0.052 - k * 0.006], [0.02, 0.086 + k * 0.016, 0.047 - k * 0.006]], [0.0038, 0.0038], { seg: 5 }), CREAM);
    return;
  }
  s.add(shoeShape(SHOE, 0.018), 0xe9e2d4);
  s.add(shoeShape(SHOE.filter(([z]) => z < 0.08).map(([z, a, b]) => [z, a + 0.003, b + 0.003] as [number, number, number]), 0.02), tone.shirtDark);
  sole(SHOE, SOLE, 0.028);
  for (let k = 0; k < 3; k += 1) {
    const z = 0.03 + k * 0.021;
    const y = 0.089 - k * 0.0095;
    s.add(strand([[-0.024, y - 0.008, z], [0, y + 0.001, z], [0.024, y - 0.008, z]], [0.0042, 0.0042], { seg: 5 }), CREAM);
  }
}

function sculptHand(s: Sculptor, side: number, tone: Tones): void {
  const palm = profileOf([[-0.072, 0.0165, 0.033, 0.002], [-0.04, 0.019, 0.036, 0.003], [-0.012, 0.0195, 0.0285], [0.012, 0.021, 0.0265], [0.032, 0.017, 0.021]]);
  s.add(palm.skin({ seg: 14, rows: 8, round: 0.5 }), tone.skin);
  for (let k = 0; k < 4; k += 1) {
    const z = 0.0285 - k * 0.0175;
    const len = [0.043, 0.05, 0.047, 0.037][k]!;
    const inward = -side;
    s.add(strand([[0, -0.066, z], [inward * 0.004, -0.072 - len * 0.5, z], [inward * 0.016, -0.074 - len, z * 0.94]], [0.0098, 0.0092, 0.0078], { seg: 7, rows: 6 }), tone.skin);
  }
  s.add(strand([[-side * 0.004, -0.018, 0.022], [-side * 0.012, -0.044, 0.043], [-side * 0.018, -0.07, 0.046]], [0.0135, 0.0112, 0.0085], { seg: 7, rows: 6 }), tone.skin);
}

function sculptLeg(hip: Sculptor, knee: Sculptor, bottom: string, boots: boolean, side: number, tone: Tones): void {
  if (bottom === "shorts" || bottom === "skirt") {
    hip.add(THIGH_SKIN.skin(), tone.skin);
    knee.add(SHIN_SKIN.skin(), tone.skin);
    knee.add(pillow(0.056, 0.05, 0.03, 0.9), tone.skinWarm, { at: [0, 0.004, 0.036] });
    if (bottom === "shorts") {
      hip.add(THIGH_CLOTH.skin({ from: -0.15, off: 0.007, round: 0.08 }), tone.pants);
      hip.add(THIGH_CLOTH.band(-0.158, -0.136, 0.011, 20), tone.pantsDark);
    } else {
      knee.add(SHIN_SKIN.band(-0.235, -0.17, 0.006, 18, 2), CREAM);
    }
    return;
  }
  const out = side * Math.PI * 0.5;
  if (bottom === "leggings") {
    hip.add(THIGH_SKIN.skin({ seg: 20, rows: 12, off: 0.005 }), tone.pants);
    knee.add(SHIN_SKIN.skin({ seg: 18, rows: 10, off: 0.005 }), tone.pants);
    hip.add(THIGH_SKIN.patch(-0.24, 0.05, out - 0.24, out + 0.24, 0.0075, 0.004, 3, 10), tone.pantsDark);
    knee.add(SHIN_SKIN.patch(-0.2, 0, out - 0.24, out + 0.24, 0.0075, 0.004, 3, 8), tone.pantsDark);
    return;
  }
  // Hose mit Bügelfalten: kleine Falten an Knie und Saum
  const folds = (y: number, a: number): number => 0.0035 * Math.sin(y * 95 + a * 2) * ramp(-0.12, -0.24, y);
  hip.add(THIGH_CLOTH.skin({ seg: 20, rows: 12, wave: folds }), tone.pants);
  if (bottom === "wide") {
    knee.add(SHIN_WIDE.skin({ seg: 26, rows: 12, round: 0.03, wave: (y, a) => 0.006 * Math.sin(a * 7) * ramp(-0.06, -0.23, y) }), tone.pants);
    knee.add(SHIN_WIDE.band(-0.234, -0.216, 0.007, 26), tone.pantsDark);
    return;
  }
  knee.add(SHIN_CLOTH.skin({ seg: 20, rows: 14, round: 0.1, wave: (y, a) => 0.0035 * Math.sin(y * 90 + a * 2) * (1 - ramp(0, -0.08, y) + ramp(-0.12, -0.2, y)) }), tone.pants);
  if (!boots) knee.add(SHIN_CLOTH.band(-0.225, -0.19, 0.006, 20, 2), bottom === "jeans" ? mixed(tone.pants, 0xbfd2e2, 0.32) : tone.pantsDark);
  if (bottom === "joggers") {
    for (const [limb, cloth, low, high] of [[hip, THIGH_CLOTH, -0.262, 0.05], [knee, SHIN_CLOTH, -0.19, 0.01]] as const) for (const at of [-0.13, 0.13]) limb.add(cloth.patch(low, high, out + at - 0.06, out + at + 0.06, 0.0045, 0.004, 1, 10), CREAM);
  }
  if (bottom === "cargo") {
    hip.add(THIGH_CLOTH.patch(-0.19, -0.075, out - 0.55, out + 0.55, 0.016, 0.016), tone.pants);
    hip.add(THIGH_CLOTH.patch(-0.1, -0.072, out - 0.6, out + 0.6, 0.021, 0.018), tone.pantsDark);
  }
}

function sculptArm(shoulder: Sculptor, elbow: Sculptor, config: AvatarConfig, tone: Tones): void {
  const style = config.shirtStyle;
  if (SHORT_SLEEVE.has(style)) {
    shoulder.add(UPPER_SKIN.skin(), tone.skin);
    elbow.add(FORE_SKIN.skin(), tone.skin);
    shoulder.add(SLEEVE.skin({ seg: 18, rows: 8, round: 0.08 }), tone.shirt);
    shoulder.add(SLEEVE.band(-0.12, -0.098, 0.004, 18), style === "striped" || style === "polo" || style === "jersey" ? CREAM : tone.shirtDark);
    if (style === "striped") shoulder.add(SLEEVE.band(-0.062, -0.034, 0.002, 18), CREAM);
    return;
  }
  if (style === "tank") {
    shoulder.add(UPPER_SKIN.skin(), tone.skin);
    elbow.add(FORE_SKIN.skin(), tone.skin);
    return;
  }
  if (style === "puffer") {
    const quilt = (y: number): number => 0.011 + 0.014 * Math.sqrt(Math.abs(Math.sin((y / 0.058) * Math.PI)));
    shoulder.add(UPPER_CLOTH.skin({ seg: 20, rows: 30, wave: (y) => quilt(y) * ramp(0.02, -0.01, y) }), tone.shirt);
    elbow.add(FORE_CLOTH.skin({ seg: 20, rows: 26, round: 0.1, wave: quilt }), tone.shirt);
    elbow.add(FORE_SKIN.skin({ from: -0.21, to: -0.15, rows: 3 }), tone.skin);
    elbow.add(FORE_CLOTH.band(-0.192, -0.168, 0.004, 18, 2), tone.shirtDark);
    return;
  }
  const loose = style === "cardigan" ? 0.007 : style === "flannel" ? 0.003 : style === "hoodie" || style === "sweater" || style === "jacket" ? 0.006 : 0;
  shoulder.add(UPPER_CLOTH.skin({ off: loose, seg: 18, rows: 12, wave: (y, a) => 0.003 * Math.sin(y * 80 + a) * ramp(-0.1, -0.2, y) }), tone.shirt);
  elbow.add(FORE_CLOTH.skin({ off: loose, seg: 18, rows: 12, round: 0.1, wave: (y, a) => 0.003 * Math.sin(y * 85 + a) * (1 - ramp(0, -0.09, y)) }), tone.shirt);
  elbow.add(FORE_SKIN.skin({ from: -0.21, to: -0.15, rows: 3 }), tone.skin);
  if (style === "suit") elbow.add(FORE_SKIN.band(-0.2, -0.17, 0.008, 18), CREAM);
  else elbow.add(FORE_CLOTH.band(-0.188, -0.155, loose + (style === "jacket" ? 0.003 : -0.001), 18, 2), tone.shirtDark);
  if (style === "sweater") shoulder.add(UPPER_CLOTH.band(-0.12, -0.085, loose + 0.002, 18), CREAM);
  if (style === "flannel") for (const [limb, cloth, rows] of [[shoulder, UPPER_CLOTH, [-0.06, -0.13, -0.2]], [elbow, FORE_CLOTH, [-0.045, -0.115]]] as const) for (const y of rows) limb.add(cloth.band(y, y + 0.024, loose + 0.0015, 18), tone.shirtDark).add(cloth.band(y + 0.04, y + 0.045, loose + 0.002, 18), CREAM);
}

/** Rumpf mit Kleidung. Alles liegt auf demselben Querschnitt, darum gibt es keine Lücken und keine Kästen. */
function sculptBody(body: Sculptor, hips: Sculptor, config: AvatarConfig, bottom: string, tone: Tones): void {
  const style = config.shirtStyle;
  const PI = Math.PI;
  hips.add(PELVIS.skin({ seg: 22, rows: 8 }), style === "dress" ? tone.shirt : tone.pants);
  if (style === "suit" || style === "jacket") {
    hips.add(PELVIS.band(0.685, 0.715, 0.007, 26, 2), LEATHER);
    hips.add(PELVIS.patch(0.68, 0.72, -0.16, 0.16, 0.013, 0.01, 4, 2), BRASS, { finish: "gloss" });
  }
  body.add(NECK.skin({ seg: 16, rows: 6 }), tone.skin);

  const crease = (y: number, a: number): number => 0.0028 * Math.sin(y * 70 + Math.sin(a) * 2.4) * ramp(0.86, 0.74, y);
  const hang = style === "suit" || style === "overalls" || style === "dress" || style === "jacket" || bottom === "skirt" ? 0.7 : 0.655;
  const coat = style === "suit" || style === "jacket";
  const under = style === "cardigan" ? CREAM : null;
  body.add(TORSO.skin({ from: hang, to: 1.13, seg: 28, rows: 18, off: coat || under !== null ? 0.002 : 0.008, round: 0.12, wave: crease }), under !== null ? under : coat ? (style === "suit" ? CREAM : 0xf0e6d2) : tone.shirt);
  // Vom Hals über die Schulter in den Ärmel, ohne Kerbe dazwischen
  for (const side of [-1, 1]) body.add(strand([style === "tank" ? [side * 0.135, 1.07, -0.003] : [side * 0.06, 1.108, -0.004], [side * 0.125, 1.076, -0.002], [side * 0.185, 1.046, 0]], [0.034, 0.05, 0.05], { seg: 12, rows: 8 }), style === "tank" ? tone.skin : tone.shirt);
  const hem = (color: number, high = 0.018, off = 0.0115): void => void body.add(TORSO.band(hang - 0.006, hang + high, off, 28), color);
  const collar = (color: number): void => void body.add(neckRing(1.132, 0.092, 0.0125), color);
  const button = (y: number, a = 0, off = 0.012, color = tone.shirtDark): void => void body.add(pillow(0.015, 0.015, 0.008, 0.8, 8), color, { at: TORSO.point(y, a, off), turn: [0, a, 0] });

  if (NEW_TOPS.has(style)) sculptNewTop(body, TORSO, config, tone, hang);
  else if (style === "tee") {
    collar(tone.shirtDark);
    hem(tone.shirtDark, 0.01);
    body.add(TORSO.patch(0.945, 1.02, 0.34, 0.86, 0.0125, 0.006, 5, 3), tone.shirtDark);
    body.add(TORSO.patch(1.008, 1.022, 0.32, 0.88, 0.0145, 0.006, 5, 1), CREAM);
  } else if (style === "striped") {
    collar(CREAM);
    for (let y = 0.7; y < 1.07; y += 0.062) body.add(TORSO.band(y, y + 0.028, 0.0105, 28, 2), CREAM);
  } else if (style === "polo") {
    hem(tone.shirtDark, 0.01);
    body.add(TORSO.patch(0.98, 1.125, -0.13, 0.13, 0.012, 0.006, 3, 6), CREAM);
    for (const y of [1.075, 1.035, 0.995]) button(y, 0, 0.0135);
    for (const side of [-1, 1]) {
      const flap = TORSO.patch(1.062, 1.146, (y) => 0.05 + (1.146 - y) * 2.4, (y) => 0.75 + (1.146 - y) * 3.2, 0.0165, 0.01, 6, 4);
      body.add(side === 1 ? flap : mirrored(flap), CREAM);
    }
    body.add(TORSO.patch(1.105, 1.148, 0.7, PI * 2 - 0.7, 0.0165, 0.01, 18, 2), CREAM);
  } else if (style === "hoodie") {
    hem(tone.shirtDark, 0.04, 0.013);
    body.add(TORSO.patch(0.725, 0.85, (y) => -0.92 + (y - 0.725) * 3, (y) => 0.92 - (y - 0.725) * 3, 0.021, 0.016, 12, 5), tone.shirtDark);
    // Kapuze: dicker Kragen, der hinten als Beutel fällt
    const ring = (y: number, r: number, back: number): [number, number, number][] => Array.from({ length: 13 }, (_, k) => {
      const a = -2.75 + (k / 12) * 5.5;
      const behind = (1 - Math.cos(a)) * 0.5;
      return [Math.sin(a) * r, y + behind * 0.035, Math.cos(a) * r * 0.86 - behind * back];
    });
    body.add(strand(ring(1.128, 0.1, 0.035), [0.018, 0.032, 0.042, 0.032, 0.018], { seg: 10, rows: 26 }), tone.shirt);
    body.add(pillow(0.2, 0.2, 0.09, 0.75, 16), tone.shirt, { at: [0, 1.06, -0.128], turn: [0.2, 0, 0] });
    body.add(pillow(0.13, 0.1, 0.05, 0.8, 12), tone.shirtDark, { at: [0, 1.12, -0.128], turn: [0.5, 0, 0] });
    for (const side of [-1, 1]) {
      const from = TORSO.point(1.1, side * 0.4, 0.02);
      body.add(strand([from, TORSO.point(1.04, side * 0.3, 0.02), TORSO.point(0.96, side * 0.26, 0.018)], [0.005, 0.005], { seg: 6 }), CREAM);
      body.add(pillow(0.012, 0.024, 0.012, 0.6, 8), BRASS, { at: TORSO.point(0.95, side * 0.26, 0.018), finish: "gloss" });
    }
  } else if (coat) {
    const suit = style === "suit";
    const low = suit ? 0.625 : 0.672;
    const open = curveOf(suit ? [[0.62, 0.32], [0.7, 0.05], [0.84, 0.05], [1.07, 0.62], [1.13, 0.9]] : [[0.66, 0.42], [0.9, 0.36], [1.07, 0.66], [1.13, 0.95]]);
    body.add(TORSO.patch(low, 1.13, open, (y) => PI * 2 - open(y), suit ? 0.015 : 0.021, suit ? 0.013 : 0.018, 32, 18), tone.shirt);
    for (const side of [-1, 1]) {
      const lapel = TORSO.patch(suit ? 0.84 : 0.93, 1.128, (y) => open(y) - 0.02, (y) => open(y) + 0.06 + 0.42 * ramp(suit ? 0.84 : 0.93, 1.03, y) * (1 - 0.35 * ramp(1.06, 1.12, y)), suit ? 0.022 : 0.029, 0.01, 6, 8);
      body.add(side === 1 ? lapel : mirrored(lapel), tone.shirtDark);
      const pocket = TORSO.patch(suit ? 0.73 : 0.955, suit ? 0.752 : 1.01, suit ? 0.62 : 0.72, suit ? 1.25 : 1.16, suit ? 0.02 : 0.027, 0.01, 5, 2);
      body.add(side === 1 ? pocket : mirrored(pocket), tone.shirtDark);
      if (!suit) button(0.965, side * 0.94, 0.028, BRASS);
    }
    body.add(TORSO.patch(1.1, 1.153, 0.85, PI * 2 - 0.85, suit ? 0.02 : 0.026, 0.012, 20, 3), tone.shirtDark);
    if (suit) {
      body.add(pillow(0.034, 0.03, 0.022, 0.6, 10), tone.shirtDark, { at: TORSO.point(1.108, 0, 0.01) });
      body.add(TORSO.patch(0.83, 1.1, (y) => -0.08 - 0.12 * ramp(1.09, 0.9, y) + 0.2 * ramp(0.87, 0.83, y), (y) => 0.08 + 0.12 * ramp(1.09, 0.9, y) - 0.2 * ramp(0.87, 0.83, y), 0.01, 0.006, 4, 12), tone.shirtDark);
      for (const y of [0.8, 0.74]) button(y, 0.02, 0.019, BRASS);
      for (const side of [-1, 1]) body.add(TORSO.patch(1.085, 1.146, side === 1 ? 0.1 : -0.62, side === 1 ? 0.62 : -0.1, 0.012, 0.008, 4, 2), CREAM);
    } else {
      body.add(TORSO.patch(low - 0.004, low + 0.03, 0.44, PI * 2 - 0.44, 0.024, 0.014, 28, 2), tone.shirtDark);
      body.add(neckRing(1.13, 0.088, 0.01), 0xe0d3ba);
    }
  } else if (style === "sweater") {
    hem(tone.shirtDark, 0.036, 0.013);
    body.add(neckRing(1.14, 0.089, 0.024, 1.35), tone.shirtDark);
    body.add(TORSO.band(0.955, 0.972, 0.0105, 28), CREAM);
    body.add(TORSO.band(1.03, 1.047, 0.0105, 28), CREAM);
    // Rautenmuster
    for (let k = 0; k < 16; k += 1) {
      const a = (k / 16) * PI * 2;
      const p = (y: number, da: number): THREE.Vector3 => TORSO.point(y, a + da, 0.0115);
      body.add(sheet(1, 1, (u, v, lift) => {
        const y = 1.001 + (v + u - 1) * 0.022;
        const q = p(y, (u - v) * 0.13);
        return lift ? q : q.multiplyScalar(0.999);
      }), CREAM);
    }
  } else if (style === "hivis") {
    collar(tone.shirtDark);
    hem(tone.shirtDark, 0.01);
    const vest = 0xf3a51e;
    const wide = (y: number): number => 0.09 + 0.6 * ramp(0.99, 1.12, y);
    body.add(TORSO.patch(0.672, 1.115, wide, (y) => PI * 2 - wide(y), 0.02, 0.014, 32, 16), vest);
    for (const y of [0.75, 0.85]) body.add(TORSO.patch(y, y + 0.036, 0.1, PI * 2 - 0.1, 0.0225, 0.004, 32, 2), 0xe9eef0);
    for (const side of [-1, 1]) {
      const strap = TORSO.patch(0.885, 1.08, 0.72, 0.98, 0.0225, 0.004, 3, 8);
      body.add(side === 1 ? strap : mirrored(strap), 0xe9eef0);
    }
  } else if (style === "dress") {
    collar(CREAM);
    body.add(TORSO.band(0.7, 0.74, 0.0125, 28, 2), tone.shirtDark);
    body.add(pillow(0.05, 0.034, 0.02, 0.7, 10), tone.shirtDark, { at: TORSO.point(0.72, 0.5, 0.018), turn: [0, 0.5, 0.3] });
    for (const y of [1.05, 1.0, 0.95]) button(y, 0, 0.011, CREAM);
  } else if (style === "overalls") {
    collar(tone.shirtDark);
    hips.add(PELVIS.band(0.66, 0.735, 0.011, 28, 3), tone.pants);
    body.add(TORSO.patch(0.7, 0.98, (y) => -0.98 + 0.34 * ramp(0.74, 0.95, y), (y) => 0.98 - 0.34 * ramp(0.74, 0.95, y), 0.018, 0.012, 14, 8), tone.pants);
    body.add(TORSO.patch(0.7, 0.9, (y) => PI - 0.98 + 0.5 * ramp(0.72, 0.9, y), (y) => PI + 0.98 - 0.5 * ramp(0.72, 0.9, y), 0.018, 0.012, 14, 6), tone.pants);
    body.add(TORSO.patch(0.86, 0.945, -0.34, 0.34, 0.024, 0.008, 8, 4), tone.pantsDark);
    for (const side of [-1, 1]) {
      const path = [[0.95, 0.52], [1.03, 0.62], [1.085, 0.85], [1.105, 1.57], [1.085, 2.35], [1.0, 2.75], [0.89, 2.86]].map(([y, a]) => TORSO.point(y!, side * a!, 0.019));
      body.add(strand(path, [0.023, 0.023], { flat: 0.3, seg: 8, rows: 24 }), tone.pants);
      body.add(pillow(0.03, 0.03, 0.014, 0.6, 10), BRASS, { at: TORSO.point(0.95, side * 0.52, 0.026), turn: [0, side * 0.52, 0], finish: "gloss" });
    }
  }
  if (bottom === "skirt") {
    const dress = style === "dress";
    const flare = new Profile(dress
      ? [{ y: 0.36, rx: 0.262, rz: 0.208 }, { y: 0.5, rx: 0.222, rz: 0.168 }, { y: 0.64, rx: 0.178, rz: 0.128 }, { y: 0.72, rx: 0.156, rz: 0.108 }]
      : [{ y: 0.42, rx: 0.236, rz: 0.184 }, { y: 0.55, rx: 0.204, rz: 0.152 }, { y: 0.65, rx: 0.174, rz: 0.12 }, { y: 0.71, rx: 0.157, rz: 0.108 }]);
    const pleat = (y: number, a: number): number => 0.011 * Math.sin(a * 11) * ramp(0.68, flare.bottom, y);
    const color = dress ? tone.shirt : tone.pants;
    hips.add(flare.skin({ seg: 66, rows: 8, off: 0.008, round: 0.02, wave: pleat }), color);
    const trim = flare.bottom;
    hips.add(sheet(66, 1, (u, v, lift) => {
      const y = trim - 0.003 + v * 0.024;
      const a = u * PI * 2;
      return flare.point(Math.max(trim, y), a, (lift ? 0.0115 : 0.006) + pleat(y, a)).setY(y);
    }), dress ? CREAM : tone.pantsDark);
  }
}

// ------------------------------------------------------------------ Kopf

const HAIRLINE = curveOf([[0, 47], [28, 50], [46, 60], [60, 76], [71, 97], [82, 98], [90, 76], [104, 80], [122, 108], [150, 117], [180, 119]]);

function sculptFace(head: Sculptor, eyes: [Sculptor, Sculptor], config: AvatarConfig, tone: Tones, plain = false): void {
  const grin = config.expression === "grin";
  const cool = config.expression === "cool";
  // Dunkle Haut errötet kaum sichtbar
  const light = new THREE.Color(tone.skin).getHSL({ h: 0, s: 0, l: 0 }).l;
  const blush = new THREE.Color(mixed(tone.skin, 0xe2604c, 0.42 * ramp(0.12, 0.6, light) + 0.06));
  const base = new THREE.Color(tone.skin);
  const cheek = headDir(40, -13);
  const lipDip = new THREE.Color(mixed(tone.skin, 0x9a5a44, 0.35));
  head.add(headSkin((d, color) => {
    color.copy(base);
    const k = Math.exp(-((Math.abs(d.x) - cheek.x) ** 2 + (d.y - cheek.y) ** 2 + (d.z - cheek.z) ** 2) / 0.034);
    color.lerp(blush, k * (grin ? 0.95 : 0.75));
    if (d.y < -0.7) color.lerp(lipDip, ramp(-0.7, -1, d.y) * 0.6);
  }), 0);

  for (const side of [-1, 1] as const) {
    // Ohr: Muschel mit Rand (unter langem Haar verdeckt)
    if (!["long", "bob", "wavy"].includes(config.hairStyle)) {
    const ear = onHead(side * 93, -3, 0.002);
    head.add(pillow(0.034, 0.08, 0.052, 0.85, 14), tone.skin, { at: ear, turn: [0, side * -0.35, side * -0.12] });
    const rim: [number, number, number][] = [[0.012, 0.026, 0.016], [0.014, 0.037, -0.004], [0.013, 0.025, -0.022], [0.011, -0.004, -0.02], [0.009, -0.03, -0.004]];
    head.add(strand(rim.map(([x, y, z]) => new THREE.Vector3(ear.x + side * x, ear.y + y, ear.z + z)), [0.006, 0.0085, 0.0075, 0.005], { seg: 7 }), tone.skin);
    head.add(pillow(0.012, 0.04, 0.026, 0.9, 10), tone.skinWarm, { at: [ear.x + side * 0.0145, ear.y, ear.z + 0.002] });
    }

    // Auge: Augapfel, Iris, Pupille, zwei Lichter, Lid mit Wimpernrand
    const eye = eyes[side === -1 ? 0 : 1];
    const az = side * 20.5;
    const o = onHead(az, 0, -0.006);
    const turn = side * 0.27;
    const put = (x: number, y: number, z: number): [number, number, number] => [o.x + Math.cos(turn) * x + Math.sin(turn) * z, y, o.z - Math.sin(turn) * x + Math.cos(turn) * z];
    const gaze = side * -0.0045;
    eye.add(new THREE.SphereGeometry(1, 18, 14), 0xfdfaf3, { at: put(0, 0, 0), turn: [0, turn, 0], size: [0.0355, 0.0405, 0.0165], finish: "gloss" });
    const iris = [0x5b3a22, 0x4a6b3a, 0x3d6d8f, 0x6b4a2a, 0x2f2620][(config.hairColor * 2 + config.skin + (config.skin > 3 ? 4 : 0)) % 5]!;
    eye.add(new THREE.SphereGeometry(1, 18, 10), mixed(iris, 0x120c08, 0.45), { at: put(gaze, 0, 0.0086), turn: [0, turn, 0], size: [0.0262, 0.0285, 0.0096], finish: "gloss" });
    eye.add(new THREE.SphereGeometry(1, 16, 10), iris, { at: put(gaze, -0.001, 0.0101), turn: [0, turn, 0], size: [0.0224, 0.0246, 0.0092], finish: "gloss" });
    eye.add(new THREE.SphereGeometry(1, 14, 8), 0x14100e, { at: put(gaze, 0, 0.0128), turn: [0, turn, 0], size: [0.0142, 0.0158, 0.0078], finish: "gloss" });
    eye.add(new THREE.SphereGeometry(1, 8, 6), 0xffffff, { at: put(gaze + 0.0078, 0.0098, 0.0184), size: 0.006, finish: "gloss" });
    eye.add(new THREE.SphereGeometry(1, 6, 5), 0xf2f6fa, { at: put(gaze - 0.0075, -0.0085, 0.0184), size: 0.0032, finish: "gloss" });
    const lidLow = cool ? 0.4 : grin ? 0.32 : 0.34;
    // Das Lid ist nach hinten gekippt, dadurch wölbt sich der Wimpernrand als Bogen über das Auge.
    const onLid = (a: number, polar: number, grow = 0): [number, number, number] => {
      const x = Math.sin(a) * Math.sin(polar);
      const y0 = Math.cos(polar);
      const z0 = Math.cos(a) * Math.sin(polar);
      const tip = cool ? 0.2 : 0.42;
      return put(x * (0.0388 + grow), (y0 * Math.cos(tip) + z0 * Math.sin(tip)) * (0.0436 + grow), (z0 * Math.cos(tip) - y0 * Math.sin(tip)) * 0.0215 + grow);
    };
    const edge = Math.PI * lidLow;
    eye.add(sheet(16, 5, (u, v, up) => new THREE.Vector3(...onLid((u - 0.5) * 3.5, edge * (1 - v), up ? 0 : -0.003))), mixed(tone.skin, tone.skinWarm, 0.5));
    const lash: [number, number, number][] = [];
    for (let k = 0; k <= 8; k += 1) lash.push(onLid(-1.55 + (k / 8) * 3.1, edge, 0.0004));
    const outer = put(side * 0.0425, 0.0165, -0.003);
    if (side === 1) lash.push(outer);
    else lash.unshift(outer);
    eye.add(strand(lash, side === 1 ? [0.0014, 0.003, 0.0036, 0.0012] : [0.0012, 0.0036, 0.003, 0.0014], { seg: 6, rows: 16 }), 0x2a1c16);

    // Unterlid: weiche Hautfalte unter dem Auge
    eye.add(strand([-1, -0.5, 0, 0.5, 1].map((k) => put(k * 0.034, -0.0412 * (1 - k * k * 0.66), 0.0095 - k * k * 0.0075)), [0.0008, 0.0034, 0.0008], { seg: 6, rows: 14 }), mixed(tone.skin, tone.skinWarm, 0.7));

    // Braue
    if (plain) continue;
    const lift = grin ? 3 : cool ? (side === 1 ? 3.5 : -1.5) : 0;
    const tilt = cool ? (side === 1 ? 2.5 : -1.5) : grin ? 2 : 1;
    head.add(strand([onHead(side * 10, 19.6 + lift, 0.003), onHead(side * 15, 21.4 + lift + tilt * 0.6, 0.0045), onHead(side * 21, 21.9 + lift + tilt, 0.005), onHead(side * 27.5, 20.6 + lift + tilt * 0.5, 0.004), onHead(side * 33, 17.6 + lift, 0.002)], [0.0056, 0.0072, 0.007, 0.0052, 0.002], { flat: 0.62, rows: 14 }), tone.brow);
  }

  // Nase: Rücken, Spitze, Nasenflügel
  head.add(strand([onHead(0, 5, -0.007), onHead(0, -3, 0.001), onHead(0, -9.5, 0.008)], [0.0065, 0.0105, 0.0155], { seg: 12, rows: 9 }), tone.skin);
  head.add(pillow(0.037, 0.032, 0.033, 0.95, 14), mixed(tone.skin, tone.skinWarm, 0.45), { at: onHead(0, -9.5, 0.013) });
  for (const side of [-1, 1]) head.add(pillow(0.018, 0.018, 0.024, 0.95, 10), mixed(tone.skin, tone.skinWarm, 0.45), { at: onHead(side * 4.6, -10.3, 0.005) });

  // Mund
  const lip = mixed(tone.skin, 0xa83a34, 0.58);
  if (plain) {
    // Brauen und Mund kommen von außen (fightFigure.ts)
  } else if (grin) {
    const half = 19;
    const top = (a: number): number => -20.5 + 3.4 * (a / half) ** 2;
    const bottom = (a: number): number => top(a) - 11.5 * Math.sqrt(Math.max(0, 1 - (a / half) ** 2)) - 0.2;
    head.add(headPatch(-half, half, top, bottom, () => 0.0025, 16, 5), 0x5d1f1f);
    head.add(headPatch(-half * 0.86, half * 0.86, (a) => top(a) - 0.4, (a) => top(a) - 4.4 * Math.sqrt(Math.max(0, 1 - (a / half) ** 2)), () => 0.0045, 12, 2), 0xfffaf0);
    head.add(headPatch(-8.5, 8.5, (a) => bottom(a) + 4.6 - (a / 8.5) ** 2 * 3.2, (a) => bottom(a) + 0.8, () => 0.0042, 8, 2), 0xd9655c);
    const rim = (f: (a: number) => number, r: number): THREE.BufferGeometry => strand(Array.from({ length: 9 }, (_, k) => onHead(-half + (k / 8) * half * 2, f(-half + (k / 8) * half * 2), 0.0035)), [0.0025, r, 0.0025], { rows: 18 });
    head.add(rim(top, 0.0048), lip).add(rim(bottom, 0.0056), lip);
  } else {
    const list: [number, number][] = cool ? [[-13, -21.8], [-5, -24], [5, -23.2], [15.5, -17.6]] : [[-16.5, -18.6], [-9, -23.4], [0, -25], [9, -23.4], [16.5, -18.6]];
    head.add(strand(list.map(([a, e]) => onHead(a, e, 0.0022)), [0.0024, 0.0056, 0.0062, 0.0056, 0.0024], { rows: 18 }), lip);
    head.add(strand([[-6, -29], [0, -30], [6, -29]].map(([a, e]) => onHead(a!, e!, 0.0005)), [0.002, 0.0062, 0.002], { rows: 10, flat: 0.6 }), mixed(tone.skin, lip, 0.5));
  }

  if (config.facialDetail === "freckles") {
    for (const [a, e] of [[24, -9], [30, -12], [36, -9], [28, -16], [35, -15], [42, -12], [5, -5], [11, -8]] as const) {
      for (const side of [-1, 1]) head.add(new THREE.SphereGeometry(1, 6, 5), mixed(tone.skin, 0x8d4a2c, 0.62), { at: onHead(side * a, e + (side === 1 ? 1 : 0), 0.0004), size: [0.0046, 0.0044, 0.0022] });
    }
  } else if (config.facialDetail === "mustache" || config.facialDetail === "beard") {
    for (const side of [-1, 1]) head.add(strand([onHead(side * 0.5, -14.6, 0.008), onHead(side * 8, -15.2, 0.011), onHead(side * 16, -17.6, 0.008), onHead(side * 23, -14.6, 0.004)], [0.0085, 0.0125, 0.0088, 0.0018], { flat: 0.7, seg: 9, rows: 16 }), config.facialDetail === "beard" ? tone.hair : tone.hairDark);
    if (config.facialDetail === "beard") {
      const top = curveOf([[0, -29], [12, -28], [20, -19], [30, -23], [52, -20], [72, 0], [84, 8]]);
      const low = curveOf([[0, -78], [40, -74], [70, -50], [84, -20]]);
      head.add(headPatch(-84, 84, (a) => top(Math.abs(a)), (a) => low(Math.abs(a)), (u, v) => {
        const a = Math.abs(u - 0.5) * 168;
        const edge = ramp(0, 0.22, v) * ramp(1, 0.8, v) * ramp(84, 60, a);
        return 0.003 + edge * (0.014 + 0.012 * ramp(40, 0, a)) + 0.0028 * Math.sin(u * 95 + v * 5) * edge;
      }, 52, 12), tone.hair);
    }
  }
}

/** Büschelige Oberfläche für Locken und Afro. */
function curls(count: number, size: number, high: number): (azimuth: number, t: number, polar: number) => number {
  const dirs = Array.from({ length: count }, (_, k) => {
    const y = 1 - (k / (count - 1)) * 1.65;
    const a = k * 2.399963;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
  });
  return (azimuth, _t, polar) => {
    const d = headDir(azimuth, 90 - polar);
    let best = -1;
    for (const c of dirs) best = Math.max(best, d.dot(c));
    const k = Math.acos(Math.min(1, best)) / size;
    return high * (Math.sqrt(Math.max(0, 1 - k * k * 0.92)) - 0.25);
  };
}

function sculptHair(head: Sculptor, config: AvatarConfig, tone: Tones): void {
  const style = config.hairStyle;
  if (style === "bald") return;
  const hat = HATS.has(config.accessory);
  const { hair, hairDark, hairLight } = tone;
  const darkTone = new THREE.Color();
  const strandTint = (color: number, k: number): THREE.Color => darkTone.set(color).lerp(new THREE.Color(k > 0 ? 0xf2b070 : 0x120c0a), Math.abs(k) * (k > 0 ? 0.06 : 0.22));
  /** Haarmasse mit feinen Rillen entlang des Fallens. */
  const cap = (volume: number, line = (a: number) => HAIRLINE(Math.abs(a)), color = hair, grooves = 34, swirl = 0): void => {
    const full = hat ? Math.min(volume, 0.013) : volume;
    head.add(headShell(line, (a, t) => {
      const edge = ramp(1.02, 0.72, t);
      return 0.005 + full * (0.35 + 0.65 * edge) + 0.0022 * Math.sin(THREE.MathUtils.degToRad(a) * grooves + t * swirl) * ramp(0.08, 0.4, t);
    }, { cols: 80, rows: 12, colors: (a, t) => strandTint(color, Math.sin(THREE.MathUtils.degToRad(a) * grooves + t * swirl) * ramp(0.05, 0.4, t)) }), color);
  };
  /** Strähne von einer Stelle am Kopf zur anderen. */
  const lock = (points: [number, number, number][], radii: number[], color = hair, flat = 0.55): void => {
    head.add(strand(points.map(([a, e, o]) => onHead(a, e, o)), radii, { flat, seg: 8, rows: 14 }), color);
  };
  const strands = (list: [number, number, number][][], radii: number[], flat?: number): void => list.forEach((points, k) => lock(points, radii, k % 3 === 1 ? hairLight : k % 3 === 2 ? hairDark : hair, flat));
  /** Vorhang aus Haar um den Hinterkopf. */
  const curtain = (length: number, open: number, wave: number, curl: number): void => {
    const shape = new Profile([
      { y: -length, rx: 0.2 + curl, rz: 0.165 + curl, z: -0.05 },
      { y: -length * 0.55, rx: 0.222, rz: 0.2, z: -0.034 },
      { y: -0.03, rx: 0.226, rz: 0.222, z: -0.012 },
      { y: 0.06, rx: 0.212, rz: 0.21, z: -0.008 },
    ]);
    head.add(sheet(60, 14, (u, v, lift) => {
      const a = open + (Math.PI * 2 - open * 2) * u;
      const y = -length + (length + 0.06) * v + (v < 0.1 ? 0.012 * Math.cos(a * 9) : 0);
      const ripple = 0.0035 * Math.sin(a * 24 + y * 6) + wave * Math.sin(y * 24 + a * 2) * (1 - v);
      // Die vorderen Kanten laufen dünn aus und liegen am Gesicht an
      const edge = ramp(0.07, 0, Math.min(u, 1 - u));
      return shape.point(Math.max(-length, y), a, lift ? ripple - 0.016 * edge : -0.03 + 0.008 * edge).setY(y + edge * 0.014 * (1 - v));
    }), hair);
  };
  const fringe = (from: number, to: number, count: number, low: number, sweep: number, r = 0.026): void => {
    if (hat) return;
    strands(Array.from({ length: count }, (_, k) => {
      const a = from + ((to - from) * k) / (count - 1);
      return [[a * 0.55 - sweep, 66, 0.017], [a - sweep * 0.4, 50, 0.026], [a + sweep * 0.5, low + Math.abs(a) * 0.1 + (k % 2) * 3, 0.01]] as [number, number, number][];
    }), [0.022, r, 0.009], 0.36);
  };

  if (sculptNewHair(head, style, tone, hat, { cap, curtain, fringe, strands, shaved: mixed(hair, tone.skin, 0.4) })) return;
  if (style === "buzz" || style === "mohawk") {
    cap(0.002, undefined, style === "buzz" ? mixed(hair, tone.skin, 0.22) : mixed(hair, tone.skin, 0.4), 40);
    if (style === "mohawk" && !hat) {
      for (let k = 0; k < 11; k += 1) {
        const e = 38 + k * 15;
        const lean = 9 + k * 0.6;
        const tall = 0.085 + 0.03 * Math.sin((k / 10) * Math.PI);
        head.add(strand([headPoint(headDir(0, e), -0.004), headPoint(headDir(0, e + lean * 0.5), tall * 0.55), headPoint(headDir(0, e + lean * 1.5), tall)], [0.029, 0.024, 0.003], { flat: 1.25, seg: 9, rows: 9 }), k % 2 ? hairLight : hair);
      }
    }
    return;
  }
  if (style === "curly" || style === "afro") {
    const afro = style === "afro";
    const line = (a: number): number => HAIRLINE(Math.abs(a)) + (afro ? 3 : 1);
    const lumps = curls(afro ? 120 : 62, afro ? 0.24 : 0.33, afro ? 0.05 : 0.062);
    head.add(headShell(line, (a, t) => {
      const top = hat ? 0.012 * ramp(0.95, 0.75, t) + (t > 0.7 ? (afro ? 0.05 : 0.03) * ramp(0.7, 0.85, t) * ramp(40, 80, Math.abs(a)) : 0) : (afro ? 0.082 : 0.024) * (0.45 + 0.55 * ramp(1.05, 0.6, t));
      return top * ramp(1.12, 0.86, t) + lumps(a, t, line(a) * t) * (hat ? 0.4 : 1) * ramp(1.15, 0.8, t);
    }, { cols: 104, rows: 32, sink: 0.02, colors: (a, t) => strandTint(hair, (lumps(a, t, line(a) * t) / (afro ? 0.05 : 0.062)) * 1.9 - 0.75) }), hair);
    return;
  }
  if (style === "short") {
    cap(0.022);
    fringe(-58, 46, 10, 34, 13, 0.037);
  } else if (style === "quiff") {
    cap(0.006, undefined, hairDark, 40);
    if (!hat) {
      cap(0.024, (a) => 46 + 6 * Math.cos(THREE.MathUtils.degToRad(a)) - 8 * ramp(50, 90, Math.abs(a)), hair, 30);
      strands(Array.from({ length: 9 }, (_, k) => {
        const a = -36 + k * 9;
        return [[a, 42, 0.008], [a * 0.9 + 2, 50, 0.05], [a * 0.7 + 6, 66, 0.07 + 0.01 * Math.cos(k)], [a * 0.8 + 20, 84, 0.034]] as [number, number, number][];
      }), [0.016, 0.031, 0.03, 0.008], 0.6);
    }
  } else if (style === "sidepart") {
    cap(0.022, undefined, hair, 30, 5);
    if (!hat) {
      strands(Array.from({ length: 8 }, (_, k) => {
        const up = 44 + k * 6.5;
        return [[34 - k * 2, up + 6, 0.012], [6 - k * 3, up + 5, 0.034], [-36 - k * 3, up - 6, 0.03], [-62 - k * 4, up - 20, 0.012]] as [number, number, number][];
      }), [0.01, 0.026, 0.026, 0.006]);
      strands(Array.from({ length: 4 }, (_, k) => [[36 + k * 4, 50 + k * 9, 0.012], [54 + k * 4, 44 + k * 8, 0.026], [74 + k * 5, 24 + k * 8, 0.01]] as [number, number, number][]), [0.01, 0.022, 0.006]);
    }
  } else if (style === "bob") {
    cap(0.024);
    curtain(0.19, 1.02, 0, 0.018);
    fringe(-52, 52, 11, 28, 0, 0.034);
  } else if (style === "long") {
    cap(0.024);
    curtain(0.46, 1.08, 0.008, 0.01);
    fringe(4, 58, 7, 22, -10, 0.034);
    fringe(-4, -58, 7, 22, 10, 0.034);
  } else {
    // Zusammengebundenes Haar: glatt nach hinten gezogen
    cap(0.012, undefined, hair, 26);
    if (!hat) {
      strands(Array.from({ length: 9 }, (_, k) => {
        const a = -52 + k * 13;
        const back = style === "pigtails" ? (a < 0 ? -100 : 100) : 180 + a * 0.35;
        return [[a, 43 - Math.abs(a) * 0.16, 0.002], [a * 1.15, 64, 0.012], [style === "pigtails" ? back * 0.7 : a * 1.6, style === "pigtails" ? 48 : 84, 0.012]] as [number, number, number][];
      }), [0.01, 0.027, 0.012], 0.3);
    }
    if (style === "ponytail") {
      const root = onHead(180, 34, 0.018);
      head.add(new THREE.TorusGeometry(0.034, 0.013, 8, 18), tone.shirt, { at: root, turn: [0.65, 0, 0] });
      for (let k = 0; k < 5; k += 1) {
        const x = (k - 2) * 0.02;
        head.add(strand([[x * 0.3, root.y - 0.005, root.z + 0.01], [x * 0.9, root.y + 0.02, root.z - 0.055], [x * 1.3, root.y - 0.075, root.z - 0.09], [x, root.y - 0.19, root.z - 0.07], [x * 0.5, root.y - 0.27, root.z - 0.09 - (k % 2) * 0.012]], [0.016, 0.031, 0.034, 0.025, 0.004], { seg: 9, rows: 18 }), k % 2 ? hairLight : hair);
      }
    } else if (style === "pigtails") {
      for (const side of [-1, 1]) {
        const root = onHead(side * 104, 14, 0.02);
        head.add(new THREE.TorusGeometry(0.027, 0.012, 8, 16), tone.shirt, { at: root, turn: [0, side * 1.4, 0] });
        for (let k = 0; k < 4; k += 1) {
          const z = (k - 1.5) * 0.02;
          head.add(strand([[root.x - side * 0.006, root.y, root.z + z * 0.3], [root.x + side * 0.05, root.y + 0.008, root.z + z], [root.x + side * 0.068, root.y - 0.085, root.z + z * 1.3], [root.x + side * (0.05 + (k % 2) * 0.012), root.y - 0.19, root.z + z * 0.5]], [0.013, 0.029, 0.031, 0.004], { seg: 9, rows: 15 }), k % 2 ? hairLight : hair);
        }
      }
    } else if (style === "bun" && !hat) {
      const root = onHead(180, 66, 0.052);
      head.add(new THREE.TorusGeometry(0.05, 0.013, 8, 22), tone.shirt, { at: onHead(180, 66, 0.02), turn: [Math.PI * 0.5 - 0.42, 0, 0] });
      head.add(pillow(0.15, 0.125, 0.15, 1, 16), hair, { at: root });
      const coil = Array.from({ length: 26 }, (_, k) => {
        const a = k * 0.62;
        const r = 0.078 * Math.sin(0.25 + (k / 25) * 1.45);
        return new THREE.Vector3(root.x + Math.sin(a) * r, root.y - 0.02 + (1 - k / 25) * 0.075, root.z + Math.cos(a) * r);
      });
      head.add(strand(coil, [0.004, 0.015, 0.016, 0.014], { seg: 7, rows: 60 }), hairLight);
      for (const side of [-1, 1]) lock([[side * 58, 26, 0.008], [side * 63, 4, 0.014], [side * 62, -20, 0.01]], [0.007, 0.0085, 0.002]);
    } else if (style === "braid") {
      const root = onHead(180, -2, 0.018);
      for (let k = 0; k < 9; k += 1) {
        const size = 1 - k * 0.05;
        const y = root.y - k * 0.043;
        const z = root.z - 0.012 - 0.018 * Math.sin((k / 9) * 2.4);
        for (const side of [-1, 1]) head.add(pillow(0.052 * size, 0.062 * size, 0.05 * size, 0.95, 10), (k + (side > 0 ? 1 : 0)) % 2 ? hair : hairLight, { at: [side * 0.019 * size, y - (side > 0 ? 0.021 : 0), z], turn: [0, 0, side * 0.62] });
      }
      const end = root.y - 9 * 0.043;
      head.add(new THREE.TorusGeometry(0.02, 0.011, 8, 14), tone.shirt, { at: [0, end + 0.01, root.z - 0.022], turn: [Math.PI * 0.5, 0, 0] });
      head.add(strand([[0, end + 0.01, root.z - 0.022], [0, end - 0.03, root.z - 0.025], [0.004, end - 0.075, root.z - 0.02]], [0.016, 0.026, 0.004], { seg: 8 }), hair);
    }
  }
}

function sculptAccessory(head: Sculptor, body: Sculptor, config: AvatarConfig, tone: Tones): void {
  const kind = config.accessory;
  const bushy = config.hairStyle === "afro" || config.hairStyle === "curly";
  if (kind === "cap") {
    const line = (a: number): number => 63 + 10 * ramp(60, 170, Math.abs(a));
    head.add(headShell(line, (a, t) => 0.026 + 0.006 * Math.sin(t * Math.PI) - 0.0022 * Math.exp(-((((Math.abs(a) + 30) % 60) - 30) ** 2) / 6) * ramp(0.05, 0.2, t), { cols: 72, rows: 12 }), tone.shirt);
    head.add(headShell((a) => line(a) + 1, (_, t) => (t > 0.86 ? 0.0295 : 0.012), { cols: 48, rows: 14 }), tone.shirtDark);
    const visor = (u: number, v: number, lift: boolean): THREE.Vector3 => {
      const a = -62 + 124 * u;
      const p = onHead(a, 90 - line(a) - 0.5, 0.022);
      const out = v * 0.135 * Math.cos((a / 62) * 1.28) ** 0.6;
      const flat = new THREE.Vector3(p.x * 0.55, 0, 1).normalize();
      return p.addScaledVector(flat, out).setY(p.y - 0.004 - out * 0.16 - (p.x / 0.2) ** 2 * out * 0.22 + (lift ? 0.006 : -0.006));
    };
    // Schirm: Oberseite und Unterseite getrennt, damit er von unten nicht durchsichtig ist
    head.add(sheet(20, 6, (u, v, lift) => visor(u, 1 - v, lift)), tone.shirtDark);
    head.add(sheet(20, 6, (u, v) => visor(u, v, false)), mixed(tone.shirtDark, 0x15110f, 0.25));
    head.add(pillow(0.03, 0.016, 0.03, 0.9, 10), tone.shirtDark, { at: onHead(0, 90, 0.034) });
    head.add(pillow(0.07, 0.056, 0.012, 0.6, 14), BRASS, { at: onHead(0, 43, 0.036), turn: [-0.72, 0, 0], finish: "gloss" });
  } else if (kind === "beanie") {
    const line = (a: number): number => 60 + 26 * ramp(40, 150, Math.abs(a));
    const rib = (a: number): number => 0.0032 * Math.abs(Math.sin(THREE.MathUtils.degToRad(a) * 22));
    head.add(headShell(line, (a, t) => 0.034 + 0.018 * ramp(0.5, 0, t) + rib(a) * ramp(0.05, 0.3, t), { cols: 132, rows: 12 }), tone.shirt);
    head.add(sheet(132, 5, (u, v, lift) => {
      const a = u * 360 - 180;
      return onHead(a, 90 - line(a) + v * 17, lift ? 0.04 + 0.007 * Math.sin(v * Math.PI) + rib(a) * 1.3 : 0.02);
    }), tone.shirtDark);
    const lumps = curls(46, 0.42, 0.016);
    const pom = new THREE.SphereGeometry(1, 26, 20);
    const position = pom.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < position.count; i += 1) {
      const d = new THREE.Vector3().fromBufferAttribute(position, i);
      const polar = THREE.MathUtils.radToDeg(Math.acos(Math.min(1, Math.max(-1, d.y))));
      d.multiplyScalar(0.044 + lumps(THREE.MathUtils.radToDeg(Math.atan2(d.x, d.z)), 0, polar));
      position.setXYZ(i, d.x, d.y, d.z);
    }
    pom.computeVertexNormals();
    head.add(pom, CREAM, { at: [0, 0.302, -0.012] });
  } else if (kind === "sunhat") {
    const straw = 0xe8c983;
    head.add(headShell((a) => 66 + 6 * ramp(60, 170, Math.abs(a)), (_, t) => 0.03 + 0.012 * Math.sin(t * Math.PI) + 0.0014 * Math.sin(t * 70), { cols: 40, rows: 40 }), straw);
    const brim = (u: number, v: number, drop: number): THREE.Vector3 => {
      const a = u * 360 - 180;
      const p = onHead(a, 90 - 66 - 6 * ramp(60, 170, Math.abs(a)), 0.022);
      const r = Math.hypot(p.x, p.z) + v * 0.165;
      const dir = THREE.MathUtils.degToRad(a);
      return new THREE.Vector3(Math.sin(dir) * r, p.y - v * v * 0.045 + 0.012 * v * Math.sin(dir * 3 + 0.8) + 0.0014 * Math.sin(v * 44) - drop, Math.cos(dir) * r);
    };
    head.add(sheet(48, 16, (u, v, lift) => brim(u, 1 - v, lift ? 0 : 0.01)), straw);
    head.add(sheet(48, 5, (u, v) => brim(u, v, 0.01)), mixed(straw, 0x8a6a3a, 0.3));
    head.add(sheet(48, 3, (u, v, lift) => onHead(u * 360 - 180, 90 - 66 - 6 * ramp(60, 170, Math.abs(u * 360 - 180)) + v * 11, lift ? 0.043 : 0.02)), tone.shirt);
  } else if (kind === "glasses" || kind === "sunglasses") {
    const dark = kind === "sunglasses";
    const frame = dark ? 0x1d1b1f : 0x3a2a22;
    for (const side of [-1, 1] as const) {
      const at: [number, number, number] = [side * 0.071, 0.001, 0.209];
      const turn: [number, number, number] = [-0.05, side * 0.2, 0];
      if (dark) {
        head.add(pillow(0.108, 0.076, 0.014, 0.55, 18), frame, { at, turn, finish: "gloss" });
        head.add(pillow(0.09, 0.06, 0.012, 0.6, 18), 0x2c3f45, { at: [at[0] + side * 0.0008, at[1], at[2] + 0.0035], turn, finish: "gloss" });
        head.add(strand([[at[0] - 0.026, 0.004, 0.2195], [at[0] - 0.01, 0.019, 0.2195]], [0.003, 0.003], { seg: 5, flat: 0.4 }), 0xdfeaf0, { finish: "gloss" });
      } else {
        head.add(new THREE.TorusGeometry(0.05, 0.0062, 8, 30), frame, { at, turn, finish: "gloss" });
        head.add(new THREE.CircleGeometry(0.047, 22), 0xe4f4ff, { at, turn, finish: "glass" });
      }
      const hinge: [number, number, number] = [side * 0.121, 0.008, 0.198];
      head.add(strand([hinge, [side * 0.176, 0.008, 0.115], [side * 0.212, 0.006, 0.0], [side * 0.213, -0.02, -0.035]], [0.0048, 0.0045, 0.0045, 0.003], { seg: 6, rows: 12 }), frame);
    }
    head.add(strand([[-0.022, 0.008, 0.214], [0, 0.016, 0.219], [0.022, 0.008, 0.214]], [0.0048, 0.0048], { seg: 6 }), dark ? BRASS : frame, { finish: "gloss" });
  } else if (kind === "scarf") {
    const wool = config.shirtColor === 0 ? 0xf0b13a : 0xd9482c;
    const ring = (y: number, r: number, phase: number): THREE.Vector3[] => Array.from({ length: 15 }, (_, k) => {
      const a = phase + (k / 14) * Math.PI * 2;
      return new THREE.Vector3(Math.sin(a) * r, y + 0.012 * Math.cos(a * 2 + phase), Math.cos(a) * r * 0.94 - 0.004);
    });
    body.add(strand(ring(1.135, 0.1, 0.4), [0.03, 0.034, 0.03], { seg: 10, rows: 34 }), wool);
    body.add(strand(ring(1.17, 0.088, 2.2), [0.026, 0.03, 0.026], { seg: 10, rows: 34 }), wool);
    const tail = (a: number, low: number, off: number): void => {
      body.add(TORSO.patch(low, 1.12, a - 0.24, a + 0.24, off, 0.018, 6, 10), wool);
      for (const y of [low + 0.03, low + 0.062]) body.add(TORSO.patch(y, y + 0.014, a - 0.245, a + 0.245, off + 0.002, 0.016, 6, 1), CREAM);
      for (let k = 0; k < 5; k += 1) {
        const p = TORSO.point(low, a - 0.2 + k * 0.1, off - 0.006);
        body.add(strand([p, [p.x, p.y - 0.032, p.z]], [0.006, 0.0035], { seg: 5 }), CREAM);
      }
    };
    tail(0.34, 0.9, 0.04);
    tail(0.62, 0.97, 0.03);
  } else if (kind === "headphones") {
    const shell = 0x2f2b33;
    const wide = bushy ? 0.045 : 0.028;
    head.add(strand([-96, -70, -40, 0, 40, 70, 96].map((a) => onHead(a < 0 ? -90 : 90, Math.max(-4, 90 - Math.abs(a)), wide)), [0.013, 0.015, 0.013], { flat: 1.5, seg: 9, rows: 30 }), shell);
    head.add(strand([-45, -20, 0, 20, 45].map((a) => onHead(a < 0 ? -90 : 90, 90 - Math.abs(a), wide - 0.009)), [0.012, 0.015, 0.012], { flat: 1.6, rows: 16 }), tone.shirt);
    for (const side of [-1, 1]) {
      head.add(pillow(0.04, 0.115, 0.105, 0.75, 16), 0x4a444f, { at: [side * 0.214, -0.004, -0.006] });
      head.add(pillow(0.042, 0.1, 0.09, 0.7, 16), shell, { at: [side * 0.234, -0.004, -0.006], finish: "gloss" });
      head.add(pillow(0.016, 0.052, 0.048, 0.9, 12), tone.shirt, { at: [side * 0.253, -0.004, -0.006], finish: "gloss" });
    }
  } else if (kind === "backpack") {
    const bag = 0x9a5f36;
    const dark = mixed(bag, 0x2a1a10, 0.35);
    body.add(pillow(0.29, 0.36, 0.15, 0.5, 20), bag, { at: [0, 0.925, -0.19] });
    body.add(pillow(0.26, 0.12, 0.17, 0.6, 16), dark, { at: [0, 1.055, -0.19] });
    body.add(pillow(0.2, 0.15, 0.07, 0.5, 16), dark, { at: [0, 0.855, -0.268] });
    body.add(pillow(0.035, 0.045, 0.02, 0.5, 8), BRASS, { at: [0, 0.93, -0.302], finish: "gloss" });
    body.add(strand([[-0.12, 1.12, -0.18], [0, 1.128, -0.18], [0.12, 1.12, -0.18]], [0.04, 0.042, 0.04], { seg: 12 }), 0x5b7f86);
    for (const side of [-1, 1]) {
      const path = [[1.03, 2.6], [1.105, 1.75], [1.085, 0.95], [1.0, 0.72], [0.88, 0.84], [0.8, 1.25], [0.79, 2.2]].map(([y, a]) => TORSO.point(y!, side * a!, 0.026));
      body.add(strand(path, [0.021, 0.021], { flat: 0.42, seg: 8, rows: 26 }), dark);
    }
  } else if (kind === "tophat") {
    const felt = 0x2a2530;
    const hatShape = new Profile([{ y: 0.12, rx: 0.2, rz: 0.202 }, { y: 0.2, rx: 0.178, rz: 0.182 }, { y: 0.34, rx: 0.182, rz: 0.186 }, { y: 0.4, rx: 0.194, rz: 0.198 }]);
    head.add(hatShape.skin({ seg: 32, rows: 10, round: 0.05 }), felt);
    head.add(hatShape.band(0.135, 0.185, 0.005, 32, 2), tone.shirt);
    for (const under of [false, true]) {
      head.add(sheet(40, 4, (u, v, lift) => {
        const a = u * Math.PI * 2;
        const k = under ? v : 1 - v;
        const r = 0.185 + k * 0.105;
        return new THREE.Vector3(Math.sin(a) * r, 0.128 + k * k * 0.035 * Math.abs(Math.sin(a)) - (under || !lift ? 0.012 : 0), Math.cos(a) * r);
      }), felt);
    }
  } else if (kind === "crown") {
    const gold = new Profile([{ y: 0.12, rx: 0.176, rz: 0.178 }, { y: 0.27, rx: 0.2, rz: 0.202 }]);
    for (const inside of [false, true]) {
      head.add(sheet(72, 4, (u, v, lift) => {
        const a = (inside ? 1 - u : u) * Math.PI * 2;
        const tooth = 0.045 + 0.075 * Math.abs(((u * 8 + 0.5) % 1) - 0.5) * 2;
        return gold.point(0.125 + v * tooth, a, inside ? -0.006 : lift ? 0.004 : -0.006);
      }), BRASS, { finish: "gloss" });
    }
    head.add(gold.band(0.122, 0.146, 0.009, 40, 2), 0xf6cf6a, { finish: "gloss" });
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2;
      head.add(pillow(0.022, 0.022, 0.022, 1, 10), 0xfff3d0, { at: gold.point(0.25, a + Math.PI / 8, 0), finish: "gloss" });
      head.add(pillow(0.022, 0.024, 0.014, 0.8, 8), [0xc0283a, 0x2f7f9c, 0x3c8b50][k % 3]!, { at: gold.point(0.165, a, 0.006), turn: [0, a, 0], finish: "gloss" });
    }
  } else if (kind === "flower") {
    const at = onHead(58, 27, bushy ? 0.075 : 0.034);
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2;
      const side = new THREE.Vector3(Math.cos(1.0), 0, -Math.sin(1.0));
      head.add(pillow(0.046, 0.046, 0.02, 0.95, 10), k % 2 ? 0xf08aa8 : 0xf6a8be, { at: at.clone().addScaledVector(side, Math.cos(a) * 0.032).add(new THREE.Vector3(0, Math.sin(a) * 0.032, 0)), turn: [0, 1.0, 0] });
    }
    head.add(pillow(0.036, 0.036, 0.026, 0.95, 10), BRASS, { at: at.clone().add(new THREE.Vector3(0.01, 0, 0.006)) });
    head.add(strand([at.clone().add(new THREE.Vector3(0, -0.03, 0)), at.clone().add(new THREE.Vector3(0.01, -0.07, -0.01))], [0.016, 0.003], { flat: 0.4 }), 0x4f8a4a);
  } else if (!sculptNewExtra(head, body, TORSO, config, tone, bushy)) sculptShopWear(head, body, config, tone, bushy);
  if (config.sticker) secondSticker(body, kind);
}

const HIDES_BACK = new Set<string>(["guitar", "backpack", "wings", "cape"]);

/** The own painting on chest or back: follows the curve of the torso just above the cloth. */
function shirtPrint(config: AvatarConfig, back: boolean): THREE.Mesh {
  const style = config.shirtStyle;
  const off = style === "jacket" ? 0.031 : style === "suit" || style === "hoodie" || style === "overalls" ? 0.026 : 0.021;
  const [low, high] = back ? [0.74, 1.05] : [0.77, 1.045];
  const [cols, rows] = [14, 10];
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rows; i += 1) {
    for (let j = 0; j <= cols; j += 1) {
      const y = low + ((high - low) * i) / rows;
      const p = TORSO.point(y, (back ? Math.PI : 0) + (j / cols - 0.5) * (back ? 1.95 : 1.68), off);
      position.push(p.x, p.y, p.z);
      uv.push(j / cols, i / rows);
    }
  }
  for (let i = 0; i < rows; i += 1) {
    for (let j = 0; j < cols; j += 1) {
      const a = i * (cols + 1) + j;
      index.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, printMaterial(config.artShirt!));
  mesh.renderOrder = 1;
  return mesh;
}

/** "2nd" on the back, over whatever hangs there. */
function secondSticker(body: Sculptor, over: AvatarConfig["accessory"]): void {
  const z = over === "guitar" || over === "backpack" || over === "wings" ? -0.36 : over === "cape" ? -0.3 : -0.185;
  body.add(pillow(0.3, 0.21, 0.02, 0.5, 20), 0xd9482c, { at: [0, 0.99, z] });
  body.add(pillow(0.27, 0.18, 0.02, 0.5, 20), 0xfffaf0, { at: [0, 0.99, z - 0.006] });
  // Seen from behind: left on the paper is right on the figure
  const line = (points: [number, number][], r: number): void => void body.add(strand(points.map(([x, y]) => [-x, 0.99 + y, z - 0.018] as [number, number, number]), [r, r], { seg: 6, rows: 26, flat: 0.6 }), 0x5b4c58);
  line([[-0.105, 0.03], [-0.095, 0.055], [-0.065, 0.062], [-0.038, 0.045], [-0.04, 0.015], [-0.075, -0.025], [-0.108, -0.058]], 0.011);
  line([[-0.108, -0.058], [-0.07, -0.058], [-0.032, -0.058]], 0.011);
  line([[-0.008, 0.05], [-0.008, 0.02], [-0.008, -0.002]], 0.007);
  line([[-0.008, 0.032], [0.014, 0.05], [0.032, 0.038], [0.034, 0.015], [0.034, -0.002]], 0.007);
  line([[0.096, 0.072], [0.096, 0.03], [0.096, -0.002]], 0.007);
  line([[0.096, 0.03], [0.074, 0.048], [0.056, 0.024], [0.072, 0], [0.096, 0.016]], 0.007);
}

/** What can be bought in the shop. */
function sculptShopWear(head: Sculptor, body: Sculptor, config: AvatarConfig, tone: Tones, bushy: boolean): void {
  const kind = config.accessory;
  if (kind === "cowboy") {
    const felt = 0x9a5f36;
    const dark = mixed(felt, 0x2a1a10, 0.4);
    const crown = new Profile([{ y: 0.11, rx: 0.192, rz: 0.2 }, { y: 0.2, rx: 0.172, rz: 0.19 }, { y: 0.29, rx: 0.14, rz: 0.176 }, { y: 0.32, rx: 0.1, rz: 0.15 }]);
    head.add(crown.skin({ seg: 32, rows: 12, round: 0.05 }), felt);
    head.add(crown.band(0.125, 0.16, 0.006, 32, 2), dark);
    head.add(pillow(0.03, 0.03, 0.014, 0.6, 10), BRASS, { at: [0, 0.143, 0.206], finish: "gloss" });
    // The brim rolls up at both sides
    const brim = (u: number, v: number, under: boolean): THREE.Vector3 => {
      const a = u * Math.PI * 2;
      const r = 0.175 + v * 0.15;
      return new THREE.Vector3(Math.sin(a) * r * (1 - 0.12 * v * Math.abs(Math.sin(a))), 0.118 + v * v * (0.105 * Math.sin(a) ** 2 - 0.02 * Math.cos(a) ** 2) - (under ? 0.011 : 0), Math.cos(a) * r * 1.08);
    };
    head.add(sheet(48, 8, (u, v, lift) => brim(u, 1 - v, !lift)), felt);
    head.add(sheet(48, 8, (u, v) => brim(u, v, true)), dark);
  } else if (kind === "goggles") {
    // Pushed up over the forehead
    head.add(sheet(64, 4, (u, v, lift) => onHead(u * 360 - 180, 34 + v * 9 - 12 * Math.abs(u - 0.5) * 2, (bushy ? 0.05 : 0.02) + (lift ? 0.012 : 0))), 0x3a3340);
    const at = onHead(0, 38, 0.036);
    head.add(pillow(0.25, 0.105, 0.05, 0.6, 22), 0xf6ebd9, { at, turn: [-0.62, 0, 0] });
    head.add(pillow(0.222, 0.08, 0.05, 0.65, 22), 0xe8652d, { at: at.clone().add(new THREE.Vector3(0, 0.007, 0.01)), turn: [-0.62, 0, 0], finish: "gloss" });
    head.add(strand([[-0.07, at.y + 0.02, at.z + 0.03], [-0.03, at.y + 0.044, at.z + 0.012]], [0.006, 0.004], { seg: 6, flat: 0.4 }), 0xffe3b8, { finish: "gloss" });
  } else if (kind === "helm") {
    const line = (a: number): number => 66 + 34 * ramp(35, 95, Math.abs(a));
    head.add(headShell(line, (_, t) => 0.042 * ramp(1.03, 0.93, t) + 0.006, { cols: 60, rows: 14 }), tone.shirt, { finish: "gloss" });
    for (const a of [-34, 0, 34]) head.add(strand([60, 78, 96, 114].map((e) => onHead(a, e, 0.05)), [0.011, 0.014, 0.011], { seg: 8, rows: 18, flat: 0.6 }), 0x3a3340);
    for (const side of [-1, 1]) head.add(strand([onHead(side * 80, 2, 0.03), onHead(side * 62, -28, 0.02), onHead(side * 20, -46, 0.012)], [0.008, 0.007], { seg: 6, rows: 14, flat: 0.5 }), 0x3a3340);
  } else if (kind === "wreath") {
    const lift = bushy ? 0.07 : 0.032;
    const shades = [0xf6a8be, 0xf5b83a, 0xf6ebd9, 0xe8652d, 0x9fc4e0];
    for (let k = 0; k < 14; k += 1) {
      const a = (k / 14) * 360 - 180;
      const at = onHead(a, 31 - 9 * Math.abs(a) / 180, lift);
      const yaw = THREE.MathUtils.degToRad(a);
      const side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      for (const w of [-1, 1]) head.add(pillow(0.05, 0.022, 0.014, 0.9, 8), 0x4f8a4a, { at: at.clone().addScaledVector(side, w * 0.028).setY(at.y - 0.012 * w), turn: [0, yaw, w * 0.5] });
      for (let p = 0; p < 5; p += 1) {
        const t = (p / 5) * Math.PI * 2 + k;
        head.add(pillow(0.027, 0.027, 0.014, 0.95, 8), shades[k % 5]!, { at: at.clone().addScaledVector(side, Math.cos(t) * 0.019).setY(at.y + Math.sin(t) * 0.019), turn: [0, yaw, 0] });
      }
      head.add(pillow(0.019, 0.019, 0.022, 0.95, 8), k % 5 === 1 ? 0xf6ebd9 : BRASS, { at: at.clone().add(new THREE.Vector3(Math.sin(yaw) * 0.006, 0, Math.cos(yaw) * 0.006)), turn: [0, yaw, 0] });
    }
  } else if (kind === "viking") {
    const iron = 0x9aa3a6;
    head.add(headShell((a) => 58 + 14 * ramp(60, 150, Math.abs(a)), (_, t) => 0.048 + 0.012 * ramp(0.4, 0, t), { cols: 48, rows: 12 }), iron, { finish: "gloss" });
    head.add(sheet(64, 4, (u, v, lift) => onHead(u * 360 - 180, 32 - 14 * ramp(60, 150, Math.abs(u * 360 - 180)) + v * 11, lift ? 0.06 : 0.03)), BRASS, { finish: "gloss" });
    head.add(strand([60, 80, 100, 120].map((e) => onHead(0, e, 0.055)), [0.014, 0.014], { seg: 8, rows: 18, flat: 0.6 }), BRASS, { finish: "gloss" });
    for (const side of [-1, 1]) {
      const root = onHead(side * 88, 36, 0.03);
      head.add(strand([root, [root.x + side * 0.1, root.y + 0.02, 0.01], [root.x + side * 0.16, root.y + 0.11, 0.03], [root.x + side * 0.13, root.y + 0.22, 0.05]], [0.04, 0.036, 0.024, 0.004], { seg: 12, rows: 22 }), CREAM);
      head.add(strand([[root.x - side * 0.008, root.y - 0.002, root.z], [root.x + side * 0.026, root.y + 0.005, root.z]], [0.05, 0.047], { seg: 14 }), BRASS, { finish: "gloss" });
    }
  } else if (kind === "guitar") {
    const wood = 0xc47a34;
    const dark = 0x4a2c1c;
    const turn: [number, number, number] = [0, 0, 0.62];
    const along = (d: number, z: number): [number, number, number] => [-Math.sin(0.62) * d, 0.86 + Math.cos(0.62) * d, z];
    body.add(pillow(0.34, 0.27, 0.085, 0.9, 24), wood, { at: along(-0.06, -0.2), turn, finish: "gloss" });
    body.add(pillow(0.25, 0.2, 0.084, 0.95, 20), wood, { at: along(0.12, -0.2), turn, finish: "gloss" });
    body.add(pillow(0.1, 0.1, 0.012, 1, 16), dark, { at: along(0.05, -0.242), turn });
    body.add(pillow(0.13, 0.024, 0.02, 0.5, 8), dark, { at: along(-0.11, -0.244), turn });
    body.add(strand([along(0.16, -0.235), along(0.62, -0.225)], [0.022, 0.018], { seg: 8, flat: 0.6 }), dark);
    body.add(pillow(0.07, 0.12, 0.03, 0.4, 10), wood, { at: along(0.66, -0.222), turn });
    for (const side of [-1, 1]) for (const d of [0.63, 0.69]) body.add(pillow(0.02, 0.016, 0.016, 0.9, 6), BRASS, { at: [along(d, 0)[0] + side * 0.042 * Math.cos(0.62), along(d, 0)[1] + side * 0.042 * Math.sin(0.62), -0.222], finish: "gloss" });
    body.add(strand([[1.1, 2.7], [1.12, 1.9], [1.08, 1.1], [0.98, 0.4], [0.86, -0.3], [0.78, -1.1], [0.76, -2.2]].map(([y, a]) => TORSO.point(y!, a!, 0.036)), [0.02, 0.02], { flat: 0.55, seg: 8, rows: 44 }), 0xd9482c);
  } else if (kind === "cape") {
    const cloth = config.shirtColor === 0 ? 0x5b4c58 : 0xd9482c;
    const fall = (u: number, v: number, inside: boolean): THREE.Vector3 => {
      const a = Math.PI + (u - 0.5) * (2.5 + v * 0.25);
      const r = 0.125 + v * 0.13 + 0.016 * Math.sin(u * 26) * v - (inside ? 0.01 : 0);
      return new THREE.Vector3(Math.sin(a) * r * 1.35, 1.15 - v * 0.72, Math.cos(a) * r - 0.045 - v * 0.05);
    };
    body.add(sheet(52, 14, (u, v, lift) => fall(u, 1 - v, !lift)), cloth);
    body.add(sheet(52, 14, (u, v) => fall(1 - u, 1 - v, true)), mixed(cloth, 0xf5b83a, 0.6));
    body.add(strand([-1.5, -0.75, 0, 0.75, 1.5].map((a) => TORSO.point(1.135, a, 0.03)), [0.022, 0.024, 0.022], { seg: 8, rows: 24 }), cloth);
    body.add(pillow(0.05, 0.05, 0.024, 0.9, 12), BRASS, { at: TORSO.point(1.125, 0, 0.05), finish: "gloss" });
  } else if (kind === "wings") {
    for (const side of [-1, 1] as const) {
      for (let row = 0; row < 3; row += 1) {
        for (let k = 0; k < 7 - row; k += 1) {
          const t = k / 6;
          const reach = (0.4 - row * 0.09) * (1 - t * 0.35);
          const lean = 0.35 + t * 1.65;
          const root: [number, number, number] = [side * (0.05 + (1 - t) * 0.17), 1.06 + (1 - t) * 0.12 - t * 0.12, -0.165 - row * 0.014];
          const tip: [number, number, number] = [root[0] + side * Math.sin(lean) * reach * (lean > 1.57 ? 0.75 : 1), root[1] + Math.cos(lean) * reach - 0.05, root[2] - 0.05];
          const mid: [number, number, number] = [(root[0] + tip[0]) / 2 + side * 0.02, (root[1] + tip[1]) / 2 + 0.02, (root[2] + tip[2]) / 2 - 0.014];
          body.add(strand([root, mid, tip], [0.03, 0.058, 0.014], { flat: 0.32, seg: 9, rows: 12 }), row === 0 ? 0xe9dcc6 : row === 1 ? 0xf6ebd9 : 0xfffaf0);
        }
      }
      body.add(strand([[side * 0.04, 1.02, -0.17], [side * 0.14, 1.13, -0.2], [side * 0.23, 1.19, -0.2]], [0.03, 0.034, 0.02], { seg: 10, rows: 14 }), 0xfffaf0);
    }
  }
}

export interface AvatarRigOptions {
  portraitPose?: boolean;
  articulated?: boolean;
  detail?: number;
  /** Ohne Hände, Brauen und Mund: die ergänzt `fightFigure.ts` als Fäuste und wechselnde Gesichter. */
  fighter?: boolean;
  /** Freie Oberteilfarbe statt der Auswahl im Editor. */
  shirt?: number;
}

/** Baut die Figur. `articulated` ergänzt Hüfte und Wirbelsäule (Fahrer, Sitzende); Knie, Ellbogen und Hände hat jede. */
export function buildAvatarRig(config: AvatarConfig, options?: AvatarRigOptions): THREE.Group {
  const key = JSON.stringify([config, options ?? null]);
  let model = sculpted.get(key);
  if (model) sculpted.delete(key);
  else model = withGrain(options?.detail ?? 0.85, () => sculptAvatar(config, options));
  sculpted.set(key, model);
  if (sculpted.size > SCULPTED_KEPT) sculpted.delete(sculpted.keys().next().value!);
  return copyRig(model);
}

/**
 * Modelling a figure takes tens of milliseconds and happens on every ride, dive and walk, mostly for the same few looks.
 * The finished shapes are kept; every caller gets joints of its own around them.
 */
const sculpted = new Map<string, THREE.Group>();
const SCULPTED_KEPT = 40;

function copyRig(model: THREE.Group): THREE.Group {
  const twins = new Map<unknown, THREE.Object3D>();
  const copy = (from: THREE.Object3D): THREE.Object3D => {
    const to = (from as THREE.Mesh).isMesh ? new THREE.Mesh((from as THREE.Mesh).geometry, (from as THREE.Mesh).material) : new THREE.Group();
    to.position.copy(from.position);
    to.quaternion.copy(from.quaternion);
    to.scale.copy(from.scale);
    to.renderOrder = from.renderOrder;
    to.castShadow = from.castShadow;
    to.receiveShadow = from.receiveShadow;
    twins.set(from, to);
    for (const child of from.children) to.add(copy(child));
    return to;
  };
  const rig = copy(model) as THREE.Group;
  // The joints (left knee, head, both eyes …) are named in userData
  for (const [name, value] of Object.entries(model.userData)) rig.userData[name] = Array.isArray(value) ? value.map((entry) => twins.get(entry) ?? entry) : twins.get(value) ?? value;
  return rig;
}

function sculptAvatar(config: AvatarConfig, options?: AvatarRigOptions): THREE.Group {
  const pick = (list: readonly { num: number }[], k: number): number => (list[k] ?? list[0]!).num;
  const skin = pick(AVATAR_SKINS, config.skin);
  const hair = pick(AVATAR_HAIR_COLORS, config.hairColor);
  const shirt = options?.shirt ?? pick(AVATAR_SHIRT_COLORS, config.shirtColor);
  const pants = pick(AVATAR_PANTS_COLORS, config.pantsColor);
  const tone: Tones = {
    skin,
    skinWarm: mixed(skin, 0xcf5b43, 0.2),
    hair,
    hairDark: mixed(hair, 0x120c0a, 0.24),
    hairLight: mixed(hair, 0xf2b070, 0.09),
    brow: mixed(hair, 0x2d2018, 0.35),
    shirt,
    shirtDark: mixed(shirt, 0x2a1626, 0.34),
    pants,
    pantsDark: mixed(pants, 0x1d1420, 0.32),
  };

  const root = new THREE.Group();
  const sculptors: Sculptor[] = [];
  const joint = (parent: THREE.Object3D, x: number, y: number, z = 0): THREE.Group => {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  };
  const sculpt = (group: THREE.Object3D): Sculptor => {
    const s = new Sculptor(group);
    sculptors.push(s);
    return s;
  };
  // Offset groups keep every part in the same coordinates with or without hip and spine joints.
  let hipsParent: THREE.Group = root;
  let bodyParent: THREE.Group = root;
  if (options?.articulated) {
    const hips = joint(root, 0, J.hipsY);
    hipsParent = joint(hips, 0, -J.hipsY);
    const spine = joint(hipsParent, 0, J.spineY);
    bodyParent = joint(spine, 0, -J.spineY);
    Object.assign(root.userData, { hips, spine, body: bodyParent });
  }

  const bottom = config.shirtStyle === "dress" ? "skirt" : config.bottomStyle;
  const hipsForm = sculpt(hipsParent);
  const bodyForm = bodyParent === hipsParent ? hipsForm : sculpt(bodyParent);
  sculptBody(bodyForm, hipsForm, config, bottom, tone);
  for (const side of [-1, 1] as const) {
    const key = side === -1 ? "left" : "right";
    const hip = joint(hipsParent, side * J.hipX, J.hipY);
    const knee = joint(hip, 0, -J.thigh);
    const ankle = joint(knee, 0, -J.shin);
    sculptLeg(sculpt(hip), sculpt(knee), bottom, config.shoeStyle === "boots", side, tone);
    const foot = joint(ankle, side * 0.004, 0.0 - J.ankleY + (J.hipY - J.thigh - J.shin - J.ankleY) * -1);
    foot.rotation.y = side * 0.12;
    sculptFoot(sculpt(foot), config.shoeStyle, tone, bottom !== "shorts" && bottom !== "skirt");
    const arm = joint(bodyParent, side * J.shoulderX, J.shoulderY);
    const elbow = joint(arm, 0, -J.upperArm);
    const hand = joint(elbow, 0, -J.forearm);
    // Locker hängend, leicht vom Körper weg
    arm.rotation.z = side * 0.13;
    elbow.rotation.set(-0.16, 0, side * -0.05);
    sculptArm(sculpt(arm), sculpt(elbow), config, tone);
    if (!options?.fighter) sculptHand(sculpt(hand), side, tone);
    Object.assign(root.userData, { [`${key}Leg`]: hip, [`${key}Knee`]: knee, [`${key}Ankle`]: ankle, [`${key}Arm`]: arm, [`${key}Elbow`]: elbow, [`${key}Hand`]: hand });
  }

  const head = joint(bodyParent, 0, 1.375);
  // Accessories of riders (goggles, helmets) are modelled for this head size.
  head.scale.setScalar(0.94);
  if (options?.portraitPose) head.rotation.set(0.02, -0.05, -0.038);
  root.userData.head = head;
  const headForm = sculpt(head);
  const lids = [-1, 1].map(() => joint(head, 0, 0.0));
  root.userData.eyes = lids;
  sculptFace(headForm, [sculpt(lids[0]!), sculpt(lids[1]!)], config, tone, options?.fighter);
  sculptHair(headForm, config, tone);
  sculptAccessory(headForm, bodyForm, config, tone);
  for (const s of sculptors) s.close();
  if (config.artShirt) for (const back of [false, true]) if (!back || config.accessory === "none" || !HIDES_BACK.has(config.accessory)) bodyParent.add(shirtPrint(config, back));

  // Statur und Größe liegen auf einer inneren Gruppe: Aufrufer skalieren die äußere selbst.
  const figure = new THREE.Group();
  figure.add(...root.children);
  if (!options?.portraitPose) {
    const wide = config.build === "slim" ? 0.9 : config.build === "sturdy" ? 1.16 : 1;
    const tall = config.height === "small" ? 0.92 : config.height === "tall" ? 1.07 : 1;
    figure.scale.set(wide * tall, tall, wide * tall);
  }
  const outer = new THREE.Group();
  outer.add(figure);
  // Joints were only stored on the inner group, so callers never found them (stiff surfers, standing lift guests).
  Object.assign(outer.userData, root.userData);
  return outer;
}
