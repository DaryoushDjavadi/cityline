/**
 * Bewohner, Besucher und Arbeiter: Looks, Posen und das Backen in fertige Netze.
 * Liefert `${pose}:${look}` und `${pose}:role:${role}`. Alle Posen eines Looks teilen sich Farben und Index,
 * alle Farbvarianten eines Körpers teilen sich Position und Normalen. Körper: `crowdBody.ts`.
 */
import * as THREE from "three";
import { armStep, legStep } from "./gait.ts";
import { CROWD, crowdJoints, crowdScale, type CrowdBody as Body, type CrowdJoints, type CrowdPalette as Palette } from "./crowdBody.ts";
import { mergeShapes } from "./figureShapes.ts";
import { VISITOR_POSE_KEYS, type RoleLookKey } from "./visitorModels.ts";

export const CIVILIANS: Body[] = [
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

// The colours of the character editor: whoever comes close on the talk card (personLook.ts) wears exactly the same
const SKINS = [0xf4d6b8, 0xecc39b, 0xdfb082, 0xc79161, 0x9d6840, 0x6f462c];
const HAIRS = [0x231d1a, 0x4a3122, 0x7c4728, 0xb8552a, 0xdfb563, 0xc7ccd2, 0xdd8b9c];
const TOPS = [0xd64527, 0x2f9c9c, 0xe2a634, 0x9a82b8, 0xebe2cc, 0x2a3e59, 0xe59aa0, 0x2f6b47, 0x3576a8, 0xc46b3a];
const BOTTOMS = [0x334d6e, 0x363b40, 0x9b8764, 0x4a5c3d, 0x6a2e35, 0x5f4432, 0x2f7f86];
const SHOE_COLORS = [0x2b2420, 0xf0e7d6, 0xb84c3a, 0x4a4a52, 0x7c5838];

export interface CrowdLook {
  body: Body;
  palette: Palette;
}

export function palette(seed: number, override: Partial<Palette> = {}): Palette {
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

const CIVILIAN_LOOKS: CrowdLook[] = Array.from({ length: 24 }, (_, i) => ({ body: CIVILIANS[i % CIVILIANS.length]!, palette: palette(i + 11, CIVILIANS[i % CIVILIANS.length]!.top === "jacket" ? { top2: 0xebe2cc } : {}) }));
export const civilianLook = (variant: number): CrowdLook => CIVILIAN_LOOKS[variant] ?? CIVILIAN_LOOKS[0]!;
export const CHARACTER_LOOK_COUNT = CIVILIAN_LOOKS.length;

function worker(kind: keyof typeof WORKERS, i: number, override: Partial<Palette>): CrowdLook {
  return { body: WORKERS[kind][i % 2]!, palette: palette(101 + i, { shoes: 0x4a3426, ...override }) };
}

const ROLE_CHARACTERS: Record<RoleLookKey, CrowdLook> = {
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

export interface Limb {
  /** Winkel des oberen Glieds, positiv = nach vorn. */
  a: number;
  /** Beugung im Knie (nach hinten) bzw. Ellbogen (nach vorn). */
  bend: number;
  /** Seitliches Abspreizen nach außen. */
  out?: number;
  /** Neigung des Fußes zum Boden, + Ferse hoch. */
  foot?: number;
}

export interface FigurePose {
  legs: [Limb, Limb];
  arms: [Limb, Limb];
  lean: number;
  lift: number;
  /** Becken dreht mit dem Schritt, der Oberkörper dagegen. */
  twist?: number;
  work?: boolean;
}

function poseFor(key: string): FigurePose {
  const name = key.replace(/\d+$/, "");
  const i = Number(key.slice(name.length) || 0);
  const still: Limb = { a: 0, bend: 0.04 };
  const rest = (sway: number): FigurePose => ({ legs: [still, still], arms: [{ a: sway, bend: 0.18, out: 0.1 }, { a: -sway, bend: 0.18, out: 0.1 }], lean: 0, lift: 0 });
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
    const run = name === "run" ? 1 : 0;
    const leg = (p: number): Limb => {
      const step = legStep(t + p, run);
      return { a: step.hip, bend: step.knee, foot: step.foot };
    };
    const arm = (p: number): Limb => {
      const step = armStep(t + p, run);
      return { a: step.swing, bend: step.bend, out: 0.14 };
    };
    return { legs: [leg(0), leg(Math.PI)], arms: [arm(0), arm(Math.PI)], lean: run ? 0.22 : 0.05, lift: run * Math.sin(t) ** 2 * 0.07, twist: Math.sin(t) * (run ? 0.17 : 0.1) };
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

// ------------------------------------------------------------------ Backen

/** Lage jedes Gelenkteils in einer Pose, in fester Reihenfolge wie `jointList`. */
function jointMatrices(body: Body, pose: FigurePose): THREE.Matrix4[] {
  const w = body.wide;
  const k = crowdScale(body);
  const thigh = CROWD.thigh * k.legs;
  const shin = CROWD.shin * k.legs;
  const reach = (l: Limb): number => thigh * Math.cos(l.a) + shin * Math.cos(l.a - l.bend) + CROWD.ankle;
  const hip = Math.max(reach(pose.legs[0]), reach(pose.legs[1])) + pose.lift;
  const move = (x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(x, y, z);
  const tilt = (a: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationX(a);
  const seated = pose.legs[0].a > 1.2;
  const turn = (a: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationY(a);
  const twist = pose.twist ?? 0;
  const seat = move(0, hip, 0).multiply(turn(twist));
  const trunk = move(0, hip, 0).multiply(turn(-twist * 1.1)).multiply(tilt(pose.lean));
  const head = trunk.clone().multiply(move(0, CROWD.headY + (k.head - 0.86) * 0.16, 0)).multiply(tilt(-pose.lean * 0.7)).multiply(turn(twist * 1.1));
  const skirt = move(0, hip, 0);
  // Im Sitzen liegt der Rock auf den Oberschenkeln
  if (seated) skirt.multiply(move(0, 0.03, 0.1)).multiply(new THREE.Matrix4().makeScale(1, 0.42, 1.25));
  // Weite Schritte nehmen den Saum mit, sonst stehen die Beine durch den Stoff
  else skirt.multiply(new THREE.Matrix4().makeScale(1, 1, 1 + Math.max(0, Math.abs(pose.legs[0].a) - 0.3, Math.abs(pose.legs[1].a) - 0.3) * 1.9));
  const out: THREE.Matrix4[] = [seat, trunk, head, skirt];
  let tool = trunk;
  for (const side of [-1, 1] as const) {
    const n = side === -1 ? 0 : 1;
    const l = pose.legs[n];
    const upperLeg = move(side * CROWD.hipX * w, hip, 0).multiply(tilt(-l.a));
    const lowerLeg = upperLeg.clone().multiply(move(0, -thigh, 0)).multiply(tilt(l.bend));
    const ankle = new THREE.Vector3(0, -shin, 0).applyMatrix4(lowerLeg);
    const foot = move(ankle.x, ankle.y, ankle.z).multiply(new THREE.Matrix4().makeRotationY(side * 0.12)).multiply(tilt(l.foot ?? -(l.a - l.bend) * (seated ? 0 : 0.42)));
    const a = pose.arms[n];
    const upperArm = trunk.clone().multiply(move(side * CROWD.shoulderX * w, CROWD.shoulderY, 0)).multiply(tilt(-a.a)).multiply(new THREE.Matrix4().makeRotationZ(side * (a.out ?? 0)));
    const lowerArm = upperArm.clone().multiply(move(0, -CROWD.upper * k.arms, 0)).multiply(tilt(-a.bend));
    if (side === 1) tool = lowerArm.clone().multiply(move(-0.01, -(CROWD.fore + 0.035) * k.arms, 0.005)).multiply(tilt(pose.work ? -0.7 : 0)).multiply(new THREE.Matrix4().makeScale(...(pose.work ? [1, 1, 1] : [0.0001, 0.0001, 0.0001]) as [number, number, number]));
    out.push(upperLeg, lowerLeg, foot, upperArm, lowerArm);
  }
  out.push(tool);
  const size = new THREE.Matrix4().makeScale(body.size, body.size, body.size);
  for (const matrix of out) matrix.premultiply(size);
  return out;
}

const jointList = (j: CrowdJoints): (THREE.BufferGeometry | null)[] => [
  j.seat, j.trunk, j.head, j.skirt,
  j.thigh[0], j.shin[0], j.foot[0], j.upper[0], j.fore[0],
  j.thigh[1], j.shin[1], j.foot[1], j.upper[1], j.fore[1],
  j.tool,
];

/** Körperform ohne Farbe: Position und Normalen je Pose, ein gemeinsamer Index. */
class BodyMold {
  private readonly parts: (THREE.BufferGeometry | null)[];
  private readonly count: number;
  readonly index: THREE.BufferAttribute;
  private readonly poses = new Map<string, THREE.BufferGeometry>();

  constructor(private readonly body: Body, joints: CrowdJoints) {
    this.parts = jointList(joints);
    let vertices = 0;
    let indices = 0;
    for (const part of this.parts) {
      vertices += part?.getAttribute("position").count ?? 0;
      indices += part?.getIndex()!.count ?? 0;
    }
    this.count = vertices;
    const index = new Uint16Array(indices);
    let v = 0;
    let c = 0;
    for (const part of this.parts) {
      if (!part) continue;
      const source = part.getIndex()!;
      for (let i = 0; i < source.count; i += 1) index[c++] = source.getX(i) + v;
      v += part.getAttribute("position").count;
    }
    this.index = new THREE.BufferAttribute(index, 1);
  }

  pose(key: string | FigurePose): THREE.BufferGeometry {
    const name = typeof key === "string" ? key : "";
    const known = name ? this.poses.get(name) : undefined;
    if (known) return known;
    const position = new Float32Array(this.count * 3);
    const normal = new Float32Array(this.count * 3);
    const matrices = jointMatrices(this.body, typeof key === "string" ? poseFor(key) : key);
    const turn = new THREE.Matrix3();
    let o = 0;
    this.parts.forEach((part, p) => {
      if (!part) return;
      const m = matrices[p]!.elements;
      const n = turn.getNormalMatrix(matrices[p]!).elements;
      const from = part.getAttribute("position").array;
      const face = part.getAttribute("normal").array;
      for (let i = 0; i < from.length; i += 3, o += 3) {
        const x = from[i]!;
        const y = from[i + 1]!;
        const z = from[i + 2]!;
        position[o] = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!;
        position[o + 1] = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!;
        position[o + 2] = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!;
        const a = face[i]!;
        const b = face[i + 1]!;
        const c = face[i + 2]!;
        const nx = n[0]! * a + n[3]! * b + n[6]! * c;
        const ny = n[1]! * a + n[4]! * b + n[7]! * c;
        const nz = n[2]! * a + n[5]! * b + n[8]! * c;
        const len = Math.hypot(nx, ny, nz) || 1;
        normal[o] = nx / len;
        normal[o + 1] = ny / len;
        normal[o + 2] = nz / len;
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    if (name) this.poses.set(name, geo);
    return geo;
  }

  /** Farben eines Looks in derselben Reihenfolge. */
  colors(joints: CrowdJoints): THREE.BufferAttribute {
    const out = new Float32Array(this.count * 3);
    let o = 0;
    for (const part of jointList(joints)) {
      if (!part) continue;
      const source = part.getAttribute("color").array as Float32Array;
      out.set(source, o);
      o += source.length;
    }
    return new THREE.BufferAttribute(out, 3);
  }
}

function dressed(mold: BodyMold, colors: THREE.BufferAttribute, key: string | FigurePose): THREE.BufferGeometry {
  const shape = mold.pose(key);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", shape.getAttribute("position"));
  geo.setAttribute("normal", shape.getAttribute("normal"));
  geo.setAttribute("color", colors);
  geo.setIndex(mold.index);
  geo.boundingBox = shape.boundingBox!.clone();
  geo.boundingSphere = shape.boundingSphere!.clone();
  geo.userData.external = true;
  return geo;
}

/** Eine einzelne Figur in fester Pose (Ersatzfiguren, Ranger im Gehege, Fallschirm); `hands` sind Dinge in der linken/rechten Hand. */
export function crowdGeometry(look: CrowdLook, pose: string | FigurePose = "idle0", hands: [THREE.BufferGeometry | null, THREE.BufferGeometry | null] = [null, null]): THREE.BufferGeometry {
  const joints = crowdJoints(look.body, look.palette);
  hands.forEach((held, n) => {
    if (held) joints.fore[n as 0 | 1] = mergeShapes([joints.fore[n as 0 | 1], held]);
  });
  const mold = new BodyMold(look.body, joints);
  const geo = dressed(mold, mold.colors(joints), pose);
  geo.userData.external = false;
  return geo;
}

/** Alle Looks in allen Posen; Schlüssel wie bei den bisherigen Besucher-Modellen. */
export function buildCharacterLooks(): Map<string, THREE.BufferGeometry> {
  const out = new Map<string, THREE.BufferGeometry>();
  const molds = new Map<Body, BodyMold>();
  const add = (look: CrowdLook, suffix: string, keys: readonly string[] = VISITOR_POSE_KEYS) => {
    const joints = crowdJoints(look.body, look.palette);
    let mold = molds.get(look.body);
    if (!mold) molds.set(look.body, (mold = new BodyMold(look.body, joints)));
    const colors = mold.colors(joints);
    for (const key of keys) out.set(`${key}:${suffix}`, dressed(mold, colors, key));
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

const HER = new Set("Mara Lea Nora Mila Frieda Ida Aylin Carla Elif Hanna Jana Katrin Merle Nadja Petra Rosa Samira Selma Svenja Ulla Wanda Yasmin Zoe Mia Emma Lina Greta Ada Ella Juna Lotte Mina Pia Romy Zeynep Clara".split(" "));
const HIS = new Set("Jonas Emil Theo Anton Luis Mats Bruno David Fabian Ibrahim Karim Lukas Malik Milan Oskar Ravi Stefan Tarek Tobias Viktor Yusuf Leo Finn Paul Nils Ben Can Fiete Hugo Kian Noah Sami Till Max".split(" "));

/** Seed for `civilianVariantFor` whose look goes with the name: no Nora with a beard, no Jonas in a dress. */
export function seedForName(seed: number, name: string, child: boolean): number {
  const first = name.split(" ")[0]!;
  const [her, his] = [HER.has(first), HIS.has(first)];
  const start = Math.abs(Math.trunc(seed));
  for (let at = start; at < start + 24; at += 1) {
    const { hair, top, legs, extra } = civilianLook(civilianVariantFor(at, child)).body;
    if (her && (hair === "bald" || extra?.includes("beard"))) continue;
    if (his && (top === "dress" || legs === "skirt")) continue;
    return at;
  }
  return start;
}
