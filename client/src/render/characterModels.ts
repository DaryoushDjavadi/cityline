/**
 * Eigene modulare Low-Poly-Figuren für Bewohner, Besucher und Arbeiter.
 * Ersetzt die bisherigen Besucher-Modelle: liefert dieselben Pose-Schlüssel (`${pose}:${look}` und
 * `${pose}:role:${role}`), damit alle Renderer unverändert weiterlaufen. Position/Normalen werden
 * zwischen Farbvarianten derselben Körperform geteilt.
 * Blickrichtung +z, Füße auf y = 0, Erwachsene ca. 1,62 m.
 */
import * as THREE from "three";
import { box, compose, type Part } from "./models.ts";
import { VISITOR_POSE_KEYS, type RoleLookKey } from "./visitorModels.ts";

// Platzhalterfarben: markieren, welcher Vertex später mit welcher Look-Farbe gefüllt wird.
const SKIN = 0x010000;
const TOP = 0x020000;
const TOP2 = 0x030000;
const PANTS = 0x040000;
const SHOES = 0x050000;
const HAIR = 0x060000;
const HAT = 0x070000;
type Slot = "skin" | "top" | "top2" | "pants" | "shoes" | "hair" | "hat";
const SLOTS: [number, Slot][] = [[SKIN, "skin"], [TOP, "top"], [TOP2, "top2"], [PANTS, "pants"], [SHOES, "shoes"], [HAIR, "hair"], [HAT, "hat"]];
type Palette = Record<Slot, number>;

interface Body {
  /** Breite von Rumpf und Gliedmaßen. */
  wide: number;
  /** Gesamtgröße (Kinder < 1). */
  size: number;
  hair: "short" | "long" | "bun" | "pony" | "curly" | "afro" | "mohawk" | "bald";
  top: "tee" | "jacket" | "hoodie" | "dress" | "stripes" | "hivis" | "overalls" | "plaid";
  legs: "long" | "shorts" | "skirt";
  hat?: "cap" | "beanie" | "sunhat" | "helmet";
  /** Werkzeug, das nur in den Arbeits-Posen in der Hand liegt. */
  tool?: "hammer" | "hoe";
  extra?: ("backpack" | "glasses" | "beard" | "bag" | "toolbelt" | "headphones")[];
}

const CIVILIANS: Body[] = [
  { wide: 1, size: 1, hair: "short", top: "tee", legs: "long" },
  { wide: 0.92, size: 0.97, hair: "long", top: "dress", legs: "skirt", extra: ["bag"] },
  { wide: 1.18, size: 1.01, hair: "bald", top: "stripes", legs: "shorts", extra: ["beard"] },
  { wide: 0.94, size: 1.04, hair: "curly", top: "jacket", legs: "long", extra: ["glasses"] },
  { wide: 0.9, size: 0.95, hair: "pony", top: "tee", legs: "shorts", hat: "cap", extra: ["backpack"] },
  { wide: 1.06, size: 0.98, hair: "bun", top: "jacket", legs: "skirt", extra: ["glasses", "bag"] },
  { wide: 1, size: 1.06, hair: "mohawk", top: "hoodie", legs: "long", extra: ["headphones"] },
  { wide: 1.02, size: 0.99, hair: "afro", top: "stripes", legs: "long" },
  { wide: 1.1, size: 1, hair: "short", top: "hoodie", legs: "shorts", hat: "beanie", extra: ["beard"] },
  { wide: 0.96, size: 0.96, hair: "long", top: "tee", legs: "long", hat: "sunhat" },
  { wide: 0.95, size: 0.72, hair: "short", top: "stripes", legs: "shorts", hat: "cap", extra: ["backpack"] },
  { wide: 0.92, size: 0.7, hair: "pony", top: "dress", legs: "skirt" },
];

const WORKERS: Record<"builder" | "lumber" | "farmer", Body[]> = {
  builder: [
    { wide: 1.1, size: 1, hair: "short", top: "hivis", legs: "long", hat: "helmet", tool: "hammer", extra: ["toolbelt", "beard"] },
    { wide: 0.96, size: 0.98, hair: "pony", top: "hivis", legs: "long", hat: "helmet", tool: "hammer", extra: ["toolbelt"] },
  ],
  lumber: [
    { wide: 1.2, size: 1.04, hair: "short", top: "plaid", legs: "long", hat: "beanie", extra: ["beard", "toolbelt"] },
    { wide: 1.02, size: 1, hair: "bun", top: "plaid", legs: "long", hat: "beanie" },
  ],
  farmer: [
    { wide: 1.08, size: 1, hair: "short", top: "overalls", legs: "long", hat: "sunhat", tool: "hoe", extra: ["beard"] },
    { wide: 0.96, size: 0.97, hair: "long", top: "overalls", legs: "long", hat: "sunhat", tool: "hoe" },
  ],
};

const SKINS = [0xf2ceb2, 0xe8c4a0, 0xd8a882, 0xb98058, 0x8d5a3b, 0x5d3b29];
const HAIRS = [0x1a1512, 0x4a2f1e, 0x7c4728, 0xb5651d, 0xdfb563, 0xc7ccd2, 0x8e2f5a];
const TOPS = [0xe2533a, 0x2f9a8a, 0xf0c04a, 0x6a5aa8, 0xf4f0e4, 0x2a3e59, 0xd86a9a, 0x7aa84a, 0x3576a8, 0xc46b3a];
const BOTTOMS = [0x334d6e, 0x363b40, 0x9b8764, 0x4a5c3d, 0x6a2e35, 0x5f4432, 0x2a3e59];
const SHOE_COLORS = [0x2b2420, 0xf0e7d6, 0xb84c3a, 0x4a4a52, 0x7c5838];

interface Look {
  body: Body;
  palette: Palette;
}

function palette(seed: number, override: Partial<Palette> = {}): Palette {
  let s = (seed * 2654435761) >>> 0 || 1;
  const pick = (list: number[]) => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return list[s % list.length]!;
  };
  return { skin: pick(SKINS), hair: pick(HAIRS), top: pick(TOPS), top2: pick(TOPS), pants: pick(BOTTOMS), shoes: pick(SHOE_COLORS), hat: pick(TOPS), ...override };
}

const CIVILIAN_LOOKS: Look[] = Array.from({ length: 24 }, (_, i) => ({ body: CIVILIANS[i % CIVILIANS.length]!, palette: palette(i + 11) }));
export const CHARACTER_LOOK_COUNT = CIVILIAN_LOOKS.length;

function worker(kind: keyof typeof WORKERS, i: number, override: Partial<Palette>): Look {
  return { body: WORKERS[kind][i % 2]!, palette: palette(101 + i, { shoes: 0x4a3426, ...override }) };
}

const ROLE_CHARACTERS: Record<RoleLookKey, Look> = {
  builder0: worker("builder", 0, { top: 0xf06b22, top2: 0x4a5058, pants: 0x2b3e54, hat: 0xf2c230 }),
  builder1: worker("builder", 1, { top: 0xd8e030, top2: 0x35404e, pants: 0x35404e, hat: 0xf4f4ee }),
  builder2: worker("builder", 2, { top: 0xf06b22, top2: 0x2f6aa8, pants: 0x243e5e, hat: 0xf4f4ee }),
  builder3: worker("builder", 3, { top: 0xf0b020, top2: 0x2d3844, pants: 0x2d3844, hat: 0xd83b32 }),
  lumber0: worker("lumber", 0, { top: 0xc83e2b, top2: 0x3a1a16, pants: 0x2c4a6b, hat: 0x2a332e }),
  lumber1: worker("lumber", 1, { top: 0x356b43, top2: 0x1c3022, pants: 0x3b444f, hat: 0xc46b3a }),
  lumber2: worker("lumber", 2, { top: 0xd48b2c, top2: 0x5a3416, pants: 0x2f435a, hat: 0x2a3e59 }),
  farmer0: worker("farmer", 0, { top: 0xd8c8a0, pants: 0x2f5a8c, hat: 0xe6c885, top2: 0xb84c3a }),
  farmer1: worker("farmer", 1, { top: 0xe0b44a, pants: 0x4a5c3d, hat: 0xf0d79d, top2: 0x6a4532 }),
  farmer2: worker("farmer", 2, { top: 0xd46a44, pants: 0x32527a, hat: 0xd9b56a, top2: 0x2a332e }),
};

/** Zusätzliche Posen nur für Arbeiter: ausholen, zuschlagen, zurück. */
export const WORK_POSE_KEYS = ["work0", "work1", "work2", "work3"] as const;

// ------------------------------------------------------------------ Posen

interface Limb {
  /** Winkel des oberen Glieds, positiv = nach vorn. */
  a: number;
  /** Beugung im Knie (nach hinten) bzw. Ellbogen (nach vorn). */
  bend: number;
  /** Seitliches Abspreizen nach außen. */
  out?: number;
}

interface Pose {
  legs: [Limb, Limb];
  arms: [Limb, Limb];
  lean: number;
  lift: number;
  work?: boolean;
}

function poseFor(key: string): Pose {
  const name = key.replace(/\d+$/, "");
  const i = Number(key.slice(name.length) || 0);
  const still: Limb = { a: 0, bend: 0.04 };
  const rest = (sway: number): Pose => ({ legs: [still, still], arms: [{ a: sway, bend: 0.18, out: 0.1 }, { a: -sway, bend: 0.18, out: 0.1 }], lean: 0, lift: 0 });
  if (name === "idle" || name === "stand") {
    const t = (i / 3) * Math.PI * 2;
    const breath = Math.sin(t) * 0.02;
    const shift = Math.sin(t + (name === "stand" ? 0.9 : 0));
    const wave = i === 2 ? 0.85 : 0.05;
    const stretch = i === 1 && name === "stand" ? 0.45 : 0;
    return {
      legs: [
        { a: shift * 0.08, bend: 0.05 + Math.max(0, shift) * 0.1 },
        { a: -shift * 0.05, bend: 0.08 + Math.max(0, -shift) * 0.08 },
      ],
      arms: [
        { a: 0.16 + Math.sin(t) * 0.14 + stretch, bend: 0.48, out: 0.3 },
        { a: -0.05 + wave + Math.cos(t) * 0.1, bend: 0.38 + wave * 0.35, out: 0.26 + (i === 1 ? 0.16 : 0) },
      ],
      lean: shift * 0.07,
      lift: breath,
    };
  }
  if (name === "walk" || name === "run") {
    const t = (i / 6) * Math.PI * 2;
    const run = name === "run";
    const leg = (p: number): Limb => ({ a: Math.sin(t + p) * (run ? 0.85 : 0.46), bend: (run ? 0.35 : 0.06) + Math.max(0, Math.cos(t + p)) * (run ? 1.25 : 0.7) });
    const arm = (p: number): Limb => ({ a: -Math.sin(t + p) * (run ? 1.05 : 0.64), bend: run ? 1.45 : 0.5, out: 0.16 });
    return { legs: [leg(0), leg(Math.PI)], arms: [arm(0), arm(Math.PI)], lean: run ? 0.22 : 0.05 + Math.sin(t) * 0.045, lift: Math.abs(Math.sin(t)) * (run ? 0.08 : 0.05) };
  }
  if (name === "work") {
    const swing = [1, 0.55, 0, 0.45][i]!;
    const arm: Limb = { a: 0.55 + swing * 1.75, bend: 0.25 + swing * 0.75, out: -0.06 };
    const front: Limb = { a: 0.32, bend: 0.35 };
    const back: Limb = { a: -0.22, bend: 0.25 };
    return { legs: [front, back], arms: [arm, arm], lean: 0.34 - swing * 0.3, lift: 0, work: true };
  }
  if (name === "sit") {
    const leg: Limb = { a: 1.52, bend: 1.5 };
    const arm: Limb = { a: 0.35, bend: 0.9, out: 0.06 };
    return { legs: [leg, leg], arms: [arm, arm], lean: 0, lift: 0 };
  }
  if (name === "cheer") {
    const t = (i / 5) * Math.PI * 2;
    const arm: Limb = { a: 2.55 + Math.sin(t) * 0.2, bend: 0.35, out: 0.34 + Math.cos(t) * 0.2 };
    return { legs: [still, still], arms: [arm, arm], lean: -0.04, lift: Math.max(0, Math.sin(t)) * 0.05 };
  }
  if (name === "jump") {
    const air = Math.sin((i / 4) * Math.PI);
    const leg: Limb = { a: 0.35 + air * 0.35, bend: 0.6 + air * 0.6 };
    const arm: Limb = { a: 0.6 + air * 2.0, bend: 0.3, out: 0.3 };
    return { legs: [leg, leg], arms: [arm, arm], lean: 0.08, lift: air * 0.34 };
  }
  return rest(Math.sin(i * 2.1) * 0.06);
}

// ------------------------------------------------------------------ Körperbau

type V = [number, number, number];

/** Konisches Glied von `from` (oben) nach `to` (unten). */
function limb(from: V, to: V, r1: number, r2: number, color: number): Part {
  const d: V = [from[0] - to[0], from[1] - to[1], from[2] - to[2]];
  const len = Math.hypot(...d);
  return {
    shape: "cyl",
    x: (from[0] + to[0]) / 2,
    y: (from[1] + to[1]) / 2,
    z: (from[2] + to[2]) / 2,
    sx: r1,
    sy: len,
    sz: r2,
    color,
    rx: Math.atan2(d[2], d[1]),
    rz: -Math.asin(Math.max(-1, Math.min(1, d[0] / len))),
  };
}

const orb = (x: number, y: number, z: number, r: number, color: number, sy = r, sz = r): Part => ({ shape: "sphere", x, y, z, sx: r, sy, sz, color });

const THIGH = 0.31;
const SHIN = 0.31;
const ANKLE = 0.085;
const UPPER = 0.23;
const FORE = 0.22;

function figure(body: Body, pose: Pose): Part[] {
  const w = body.wide;
  const has = (e: NonNullable<Body["extra"]>[number]) => body.extra?.includes(e);
  const parts: Part[] = [];
  const reach = (l: Limb) => THIGH * Math.cos(l.a) + SHIN * Math.cos(l.a - l.bend) + ANKLE;
  const hip = Math.max(reach(pose.legs[0]), reach(pose.legs[1])) + pose.lift;
  const lean = (y: number) => Math.sin(pose.lean) * (y - hip);

  // Beine
  for (const side of [-1, 1] as const) {
    const l = pose.legs[side === -1 ? 0 : 1];
    const top: V = [side * 0.087 * w, hip, 0];
    const knee: V = [top[0], hip - Math.cos(l.a) * THIGH, Math.sin(l.a) * THIGH];
    const foot: V = [top[0], knee[1] - Math.cos(l.a - l.bend) * SHIN, knee[2] + Math.sin(l.a - l.bend) * SHIN];
    const thighColor = body.legs === "skirt" ? SKIN : PANTS;
    const shinColor = body.legs === "long" ? PANTS : SKIN;
    parts.push(limb(top, knee, 0.078 * w, 0.062 * w, thighColor), orb(knee[0], knee[1], knee[2], 0.06 * w, shinColor));
    parts.push(limb(knee, foot, 0.06 * w, 0.048 * w, shinColor));
    parts.push(box(foot[0], foot[1] - 0.038, foot[2] + 0.04, 0.12 * w, 0.085, 0.21, SHOES));
    parts.push(box(foot[0], foot[1] - 0.075, foot[2] + 0.04, 0.128 * w, 0.022, 0.22, 0x2a2420));
  }

  // Becken, Rumpf, Hals
  const sh = hip + 0.41;
  parts.push(box(0, hip + 0.01, 0, 0.27 * w, 0.13, 0.17 * w, body.legs === "skirt" ? TOP : PANTS));
  parts.push(limb([0, sh + 0.01, lean(sh)], [0, hip + 0.04, lean(hip + 0.04)], 0.17 * w, 0.135 * w, TOP));
  parts.push(orb(0, sh - 0.015, lean(sh), 0.17 * w, TOP, 0.085, 0.12 * w));
  parts.push(limb([0, sh + 0.11, lean(sh + 0.11)], [0, sh, lean(sh)], 0.05, 0.056, SKIN));
  const front = 0.145 * w;
  const chest = (y: number, x: number, sx: number, sy: number, color: number, z = front) => box(x, y, lean(y) + z, sx, sy, 0.022, color);
  if (body.top === "jacket") {
    parts.push(chest(hip + 0.22, 0, 0.085 * w, 0.32, TOP2));
    for (const side of [-1, 1]) parts.push(chest(sh - 0.07, side * 0.062 * w, 0.038, 0.13, 0x2a2622, front + 0.008));
  } else if (body.top === "stripes") {
    for (let k = 0; k < 3; k += 1) parts.push(limb([0, hip + 0.33 - k * 0.1, lean(hip + 0.3 - k * 0.1)], [0, hip + 0.29 - k * 0.1, lean(hip + 0.3 - k * 0.1)], (0.171 - k * 0.011) * w, (0.168 - k * 0.011) * w, TOP2));
  } else if (body.top === "hoodie") {
    parts.push(orb(0, sh + 0.02, lean(sh) - 0.11, 0.115 * w, TOP, 0.075, 0.08), chest(hip + 0.14, 0, 0.17 * w, 0.1, TOP2, front - 0.005));
    for (const side of [-1, 1]) parts.push(chest(sh - 0.09, side * 0.032, 0.012, 0.11, 0xf4f0e4, front + 0.012));
  } else if (body.top === "dress") {
    parts.push(limb([0, hip + 0.08, 0], [0, hip - 0.25, 0], 0.14 * w, 0.25 * w, TOP), limb([0, hip + 0.1, 0], [0, hip + 0.06, 0], 0.148 * w, 0.148 * w, TOP2));
  } else if (body.top === "hivis") {
    for (const y of [hip + 0.13, hip + 0.22]) parts.push(limb([0, y + 0.018, lean(y)], [0, y - 0.018, lean(y)], 0.163 * w, 0.159 * w, 0xe8eef0));
    parts.push(chest(hip + 0.24, 0, 0.03, 0.3, TOP2, front + 0.012));
  } else if (body.top === "overalls") {
    parts.push(chest(hip + 0.17, 0, 0.19 * w, 0.19, PANTS), chest(hip + 0.17, 0, 0.08, 0.06, TOP2, front + 0.014));
    for (const side of [-1, 1]) parts.push(chest(sh - 0.08, side * 0.075 * w, 0.038, 0.17, PANTS), orb(side * 0.075 * w, hip + 0.25, lean(hip + 0.25) + front + 0.02, 0.016, 0xe2b13a));
  } else if (body.top === "plaid") {
    for (let k = 0; k < 3; k += 1) parts.push(chest(hip + 0.13 + k * 0.1, 0, 0.27 * w, 0.02, TOP2));
    for (const x of [-0.075, 0.075]) parts.push(chest(hip + 0.22, x * w, 0.022, 0.34, TOP2, front + 0.004));
  } else {
    parts.push(chest(sh - 0.09, 0.07 * w, 0.055, 0.055, TOP2));
  }
  if (body.legs !== "skirt") parts.push(box(0, hip + 0.075, 0, 0.285 * w, 0.035, 0.19 * w, 0x3a2e26), chest(hip + 0.075, 0, 0.045, 0.032, 0xd8b45a, 0.096 * w));
  else if (body.top !== "dress") parts.push(limb([0, hip + 0.08, 0], [0, hip - 0.2, 0], 0.14 * w, 0.22 * w, PANTS));

  // Arme: kurze Ärmel bei T-Shirt, Streifen, Kleid und Latzhose
  const short = body.top === "tee" || body.top === "stripes" || body.top === "dress" || body.top === "overalls";
  for (const side of [-1, 1] as const) {
    const l = pose.arms[side === -1 ? 0 : 1];
    const out = l.out ?? 0;
    const top: V = [side * 0.19 * w, sh - 0.02, lean(sh)];
    const dir = (angle: number, len: number, from: V): V => [from[0] + side * Math.sin(out) * len, from[1] - Math.cos(angle) * Math.cos(out) * len, from[2] + Math.sin(angle) * Math.cos(out) * len];
    const elbow = dir(l.a, UPPER, top);
    const hand = dir(l.a + l.bend, FORE, elbow);
    parts.push(orb(top[0], top[1], top[2], 0.064 * w, TOP));
    parts.push(limb(top, elbow, 0.055 * w, 0.044 * w, TOP), orb(elbow[0], elbow[1], elbow[2], 0.043 * w, short ? SKIN : TOP));
    parts.push(limb(elbow, hand, 0.041 * w, 0.033 * w, short ? SKIN : TOP), orb(hand[0], hand[1], hand[2], 0.047, SKIN));
    if (side === 1 && pose.work && body.tool) {
      const hoe = body.tool === "hoe";
      const along = l.a + l.bend + 0.7;
      const tip: V = [hand[0] - 0.05, hand[1] - Math.cos(along) * (hoe ? 0.62 : 0.2), hand[2] + Math.sin(along) * (hoe ? 0.62 : 0.2)];
      parts.push(limb([hand[0] - 0.05, hand[1], hand[2]], tip, 0.018, 0.018, 0x8a5a32));
      parts.push(box(tip[0], tip[1], tip[2], hoe ? 0.14 : 0.13, hoe ? 0.035 : 0.06, hoe ? 0.09 : 0.06, 0x8e969c, { rx: -along }));
    }
    if (side === 1 && has("bag")) parts.push(box(hand[0] + 0.03, hand[1] - 0.11, hand[2], 0.07, 0.15, 0.17, HAT), box(hand[0] + 0.02, hand[1] - 0.01, hand[2], 0.02, 0.07, 0.07, 0x3a2e26));
  }

  // Kopf
  const headStart = parts.length;
  const hy = sh + 0.23;
  const hz = lean(hy);
  const at = (x: number, y: number, z: number, r: number, color: number, sy = r, sz = r) => parts.push(orb(x, hy + y, hz + z, r, color, sy, sz));
  const slab = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number) => parts.push(box(x, hy + y, hz + z, sx, sy, sz, color));
  at(0, 0, 0, 0.152, SKIN, 0.162, 0.145);
  for (const side of [-1, 1]) {
    at(side * 0.148, -0.01, 0, 0.033, SKIN);
    at(side * 0.052, 0.012, 0.136, 0.022, 0x1d1714, 0.028, 0.014);
    at(side * 0.046, 0.022, 0.15, 0.007, 0xffffff);
    slab(side * 0.053, 0.06, 0.138, 0.046, 0.012, 0.014, HAIR);
    at(side * 0.09, -0.038, 0.112, 0.025, 0xe89080, 0.014, 0.012);
  }
  at(0, -0.022, 0.148, 0.022, SKIN);
  slab(0, -0.066, 0.134, 0.052, 0.012, 0.014, 0x9a483b);
  if (has("beard")) {
    at(0, -0.088, 0.052, 0.112, HAIR, 0.078, 0.098);
    slab(0, -0.044, 0.146, 0.09, 0.02, 0.022, HAIR);
    slab(0, -0.072, 0.148, 0.044, 0.01, 0.014, 0x9a483b);
  }
  const hatted = body.hat !== undefined;
  if (body.hair !== "bald") {
    if (!hatted) at(0, 0.055, -0.02, 0.163, HAIR, 0.135, 0.155);
    else at(0, 0.02, -0.045, 0.148, HAIR, 0.13, 0.125);
    if (!hatted && body.hair !== "mohawk") slab(-0.035, 0.125, 0.11, 0.17, 0.045, 0.055, HAIR);
    if (body.hair === "long") {
      slab(0, -0.1, -0.115, 0.27, 0.24, 0.085, HAIR);
      for (const side of [-1, 1]) slab(side * 0.142, -0.07, -0.025, 0.055, 0.22, 0.11, HAIR);
    } else if (body.hair === "pony") {
      at(0, 0.03, -0.185, 0.062, HAIR);
      parts.push(limb([0, hy + 0.02, hz - 0.2], [0, hy - 0.19, hz - 0.22], 0.052, 0.018, HAIR));
    } else if (body.hair === "bun") {
      at(0, hatted ? 0 : 0.165, hatted ? -0.175 : -0.075, 0.075, HAIR);
    } else if (body.hair === "curly" && !hatted) {
      for (const [x, y, z] of [[-0.11, 0.11, 0.03], [0.11, 0.11, 0.03], [0, 0.17, 0], [-0.06, 0.15, 0.08], [0.07, 0.14, -0.08], [-0.13, 0.02, -0.07], [0.13, 0.02, -0.07]] as const) at(x, y, z, 0.066, HAIR);
    } else if (body.hair === "afro" && !hatted) {
      at(0, 0.09, -0.055, 0.215, HAIR, 0.19, 0.19);
    } else if (body.hair === "mohawk" && !hatted) {
      for (let k = 0; k < 5; k += 1) slab(0, 0.19 - Math.abs(k - 2) * 0.022, 0.1 - k * 0.055, 0.045, 0.1, 0.05, HAIR);
    }
  }
  if (body.hat === "cap") {
    at(0, 0.082, -0.008, 0.162, HAT, 0.1, 0.158);
    slab(0, 0.085, 0.18, 0.19, 0.022, 0.12, HAT);
  } else if (body.hat === "beanie") {
    at(0, 0.09, -0.012, 0.165, HAT, 0.128, 0.16);
    parts.push(limb([0, hy + 0.095, hz - 0.008], [0, hy + 0.055, hz - 0.008], 0.164, 0.166, HAT));
    at(0, 0.222, -0.012, 0.042, 0xf4f0e4);
  } else if (body.hat === "sunhat") {
    parts.push(limb([0, hy + 0.1, hz], [0, hy + 0.078, hz], 0.27, 0.285, HAT), limb([0, hy + 0.2, hz], [0, hy + 0.095, hz], 0.125, 0.155, HAT));
    parts.push(limb([0, hy + 0.122, hz], [0, hy + 0.098, hz], 0.154, 0.158, TOP2));
  } else if (body.hat === "helmet") {
    at(0, 0.082, 0, 0.178, HAT, 0.13, 0.172);
    parts.push(limb([0, hy + 0.092, hz + 0.01], [0, hy + 0.07, hz + 0.01], 0.19, 0.198, HAT));
    slab(0, 0.205, -0.005, 0.04, 0.03, 0.24, HAT);
  }
  if (has("glasses")) {
    for (const side of [-1, 1]) {
      for (const dy of [0.046, -0.018]) slab(side * 0.055, dy, 0.156, 0.075, 0.009, 0.01, 0x2a2622);
      for (const dx of [-0.036, 0.036]) slab(side * 0.055 + dx, 0.014, 0.156, 0.009, 0.064, 0.01, 0x2a2622);
    }
    slab(0, 0.024, 0.158, 0.036, 0.009, 0.01, 0x2a2622);
  }
  if (has("headphones")) {
    slab(0, 0.19, -0.01, 0.3, 0.028, 0.04, 0x2a2e30);
    for (const side of [-1, 1]) slab(side * 0.17, 0.0, -0.005, 0.052, 0.1, 0.085, 0x2a2e30);
  }
  if (has("backpack")) {
    parts.push(box(0, hip + 0.23, lean(hip + 0.23) - 0.19 * w, 0.23 * w, 0.28, 0.11, HAT), box(0, hip + 0.17, lean(hip + 0.17) - 0.26 * w, 0.17 * w, 0.11, 0.045, TOP2));
    for (const side of [-1, 1]) parts.push(chest(hip + 0.27, side * 0.1 * w, 0.032, 0.26, HAT, front + 0.006));
  }
  if (has("toolbelt")) {
    for (const side of [-1, 1]) parts.push(box(side * 0.155 * w, hip + 0.01, 0.04, 0.055, 0.11, 0.1, 0x7c5838));
    parts.push(box(0.165 * w, hip - 0.08, 0.06, 0.022, 0.13, 0.022, 0x8e969c));
  }

  if (body.size < 0.85) {
    // Kinder: größerer Kopf und kürzere Beine, damit sie nicht wie geschrumpfte Erwachsene wirken.
    const neck = (sh + 0.06);
    for (let i = headStart; i < parts.length; i += 1) {
      const p = parts[i]!;
      const k = 1.24;
      p.x *= k;
      p.z *= k;
      p.y = neck + (p.y - neck) * k;
      p.sx *= k;
      p.sy *= k;
      p.sz *= k;
    }
    for (let i = 0; i < headStart; i += 1) {
      const p = parts[i]!;
      if (p.y < hip + 0.02) {
        p.y *= 0.9;
        p.sy *= 0.92;
      }
    }
  }
  if (body.size !== 1) {
    for (const p of parts) {
      p.x *= body.size;
      p.y *= body.size;
      p.z *= body.size;
      p.sx *= body.size;
      p.sy *= body.size;
      p.sz *= body.size;
    }
  }
  return parts;
}

// ------------------------------------------------------------------ Backen

interface Template {
  geometry: THREE.BufferGeometry;
  /** Platzhalter je Vertex, -1 = feste Farbe. */
  slots: Int8Array;
}

function template(body: Body, key: string): Template {
  const geometry = compose(figure(body, poseFor(key)));
  const colors = geometry.getAttribute("color") as THREE.BufferAttribute;
  const marks = SLOTS.map(([hex]) => new THREE.Color(hex));
  const slots = new Int8Array(colors.count);
  for (let i = 0; i < colors.count; i += 1) {
    slots[i] = marks.findIndex((c) => Math.abs(c.r - colors.getX(i)) < 1e-5 && colors.getY(i) < 1e-5 && colors.getZ(i) < 1e-5);
  }
  return { geometry, slots };
}

function paint(t: Template, colors: Palette): THREE.BufferGeometry {
  const source = t.geometry.getAttribute("color") as THREE.BufferAttribute;
  const next = new Float32Array(source.array as Float32Array);
  const tints = SLOTS.map(([, slot]) => new THREE.Color(colors[slot]));
  for (let i = 0; i < t.slots.length; i += 1) {
    const tint = tints[t.slots[i]!];
    if (!tint) continue;
    next[i * 3] = tint.r;
    next[i * 3 + 1] = tint.g;
    next[i * 3 + 2] = tint.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", t.geometry.getAttribute("position"));
  geo.setAttribute("normal", t.geometry.getAttribute("normal"));
  geo.setAttribute("color", new THREE.BufferAttribute(next, 3));
  geo.setIndex(t.geometry.getIndex());
  if (!t.geometry.boundingBox) t.geometry.computeBoundingBox();
  if (!t.geometry.boundingSphere) t.geometry.computeBoundingSphere();
  if (t.geometry.boundingBox) geo.boundingBox = t.geometry.boundingBox.clone();
  if (t.geometry.boundingSphere) geo.boundingSphere = t.geometry.boundingSphere.clone();
  geo.userData.external = true;
  return geo;
}

/** Alle Looks in allen Posen; Schlüssel wie bei den bisherigen Besucher-Modellen. */
export function buildCharacterLooks(): Map<string, THREE.BufferGeometry> {
  const out = new Map<string, THREE.BufferGeometry>();
  const cache = new Map<Body, Map<string, Template>>();
  const add = (look: Look, suffix: string, keys: readonly string[] = VISITOR_POSE_KEYS) => {
    let poses = cache.get(look.body);
    if (!poses) cache.set(look.body, (poses = new Map()));
    for (const key of keys) {
      let t = poses.get(key);
      if (!t) poses.set(key, (t = template(look.body, key)));
      out.set(`${key}:${suffix}`, paint(t, look.palette));
    }
  };
  CIVILIAN_LOOKS.forEach((look, index) => add(look, String(index)));
  for (const [role, look] of Object.entries(ROLE_CHARACTERS)) add(look, `role:${role}`, [...VISITOR_POSE_KEYS, ...WORK_POSE_KEYS]);
  return out;
}

const CHILD_LOOKS = [10, 11, 22, 23];
const ADULT_LOOKS = Array.from({ length: CHARACTER_LOOK_COUNT }, (_, i) => i).filter((i) => !CHILD_LOOKS.includes(i));

/** Kinder bekommen nur kindliche, bartlose Looks; Erwachsene nie die Kinderkörper. */
export function civilianVariantFor(seed: number, child: boolean): number {
  const list = child ? CHILD_LOOKS : ADULT_LOOKS;
  const i = Math.abs(Math.trunc(seed)) % list.length;
  return list[i]!;
}
