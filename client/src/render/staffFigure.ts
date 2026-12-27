/**
 * Personal und Einsatzkräfte: gleiche Körper wie die Leute in Stadt und Park (`crowdBody.ts`), aber mit echten
 * Gelenken an Hüfte, Knie, Schulter und Ellbogen, damit Laufen und Arbeiten weich aussieht.
 */
import * as THREE from "three";
import { CROWD, crowdJoints, crowdScale, type CrowdBody, type CrowdPalette } from "./crowdBody.ts";
import { crowdGeometry, type CrowdLook, type FigurePose, type Limb } from "./characterModels.ts";
import { mergeShapes } from "./figureShapes.ts";
import { box, compose, cylPart as cyl, type Part } from "./models.ts";

export interface StaffLook {
  top: CrowdBody["top"];
  shirt: number;
  /** Zweite Farbe: Weste, Streifen, Hutband. */
  accent: number;
  trousers: number;
  legs?: CrowdBody["legs"];
  shoes?: number;
  skin?: number;
  hair?: number;
  style?: "short" | "long" | "bun" | "beard";
  hat?: CrowdBody["hat"];
  hatColor?: number;
  extra?: CrowdBody["extra"];
  mood?: CrowdBody["mood"];
  wide?: number;
}

export const STAFF_LOOKS = {
  janitor: { top: "hivis", shirt: 0x18a39b, accent: 0xf4f7f5, trousers: 0x2c4c58, hat: "cap", hatColor: 0x169a94, extra: ["toolbelt"] },
  mechanic: { top: "overalls", shirt: 0xf07822, accent: 0xfff2c2, trousers: 0x1e4d8c, hat: "helmet", hatColor: 0xffcc22, extra: ["toolbelt"] },
  ranger: { top: "vest", shirt: 0xd9c48c, accent: 0x4d6b3e, trousers: 0x3b5332, shoes: 0x462f1e, hat: "ranger", hatColor: 0x8e6b40, extra: ["bedroll"] },
  police: { top: "police", shirt: 0x1f3a6b, accent: 0xe4ebf2, trousers: 0x162238, shoes: 0x18181c, hat: "police", hatColor: 0x1f3a6b },
  medic: { top: "hivis", shirt: 0xf0a623, accent: 0xe9b72c, trousers: 0x223042, hat: "helmet", hatColor: 0xd93c28 },
} satisfies Record<string, StaffLook>;

const STAFF_SKINS = [0xe9cfa6, 0xf2ceb2, 0xd8a882, 0xb98058, 0x8d5a3b, 0x6a432c];
const STAFF_HAIRS = [0x4a3426, 0x1a1512, 0x7c4728, 0xdfb563, 0xb5651d, 0x8e8a84];
const STAFF_STYLES = ["short", "long", "bun", "beard"] as const;

function lookOf(staff: StaffLook, who: number): CrowdLook {
  const style = staff.style ?? STAFF_STYLES[(who * 5 + 2) % STAFF_STYLES.length]!;
  const body: CrowdBody = {
    wide: staff.wide ?? 1,
    size: 1.06,
    hair: style === "beard" ? "short" : style,
    top: staff.top,
    legs: staff.legs ?? "long",
    ...(staff.hat ? { hat: staff.hat } : {}),
    ...(staff.mood ? { mood: staff.mood } : {}),
    extra: [...(staff.extra ?? []), ...(style === "beard" ? (["beard"] as const) : [])],
  };
  const palette: CrowdPalette = {
    skin: staff.skin ?? STAFF_SKINS[who % STAFF_SKINS.length]!,
    hair: staff.hair ?? STAFF_HAIRS[(who * 3 + 1) % STAFF_HAIRS.length]!,
    top: staff.shirt,
    top2: staff.accent,
    pants: staff.trousers,
    shoes: staff.shoes ?? 0x3a2a22,
    hat: staff.hatColor ?? staff.accent,
  };
  return { body, palette };
}

/** Bauteile in der Hand: Koordinaten ab Handmitte, y nach oben den Unterarm hinauf. */
function held(parts: Part[] | undefined): THREE.BufferGeometry | null {
  if (!parts?.length) return null;
  return compose(parts).translate(0, -CROWD.fore - 0.035, 0);
}

/** Eimer, der senkrecht unter der Hand hängt; `tilt` gleicht den Winkel des Unterarms aus. */
function bucket(tilt: number, color = 0x9aa6b2, rim = 0xe8c454): Part[] {
  const at = (down: number, side = 0): [number, number, number] => [side, -down * Math.cos(tilt), -down * Math.sin(tilt)];
  const turn = { rx: tilt };
  return [
    cyl(...at(0.19), 0.082, 0.16, color, turn),
    cyl(...at(0.11), 0.092, 0.022, rim, turn),
    box(...at(0.055, -0.078), 0.012, 0.11, 0.012, 0x4a4038, turn),
    box(...at(0.055, 0.078), 0.012, 0.11, 0.012, 0x4a4038, turn),
    box(...at(0.004), 0.166, 0.014, 0.014, 0x4a4038, turn),
  ];
}
const BUCKET = bucket(0.35);
const CLIPBOARD: Part[] = [
  box(0.03, -0.02, 0.05, 0.02, 0.17, 0.13, 0x8a5a32, { rx: -0.3 }),
  box(0.045, -0.02, 0.055, 0.012, 0.14, 0.105, 0xf6f0dc, { rx: -0.3 }),
];
const PADDLE: Part[] = [
  cyl(0, -0.12, 0.02, 0.014, 0.24, 0x2a2d34),
  cyl(0, -0.31, 0.02, 0.1, 0.028, 0xf6f2e8, { rx: Math.PI / 2 }),
  cyl(0, -0.31, 0.02, 0.066, 0.036, 0xd83b32, { rx: Math.PI / 2 }),
];
export const STAFF_HANDS = { bucket: BUCKET, yellowBucket: bucket(0.35, 0xf2c23a, 0xe8f2f0), clipboard: CLIPBOARD, paddle: PADDLE };

/** Unbewegte Ersatzfigur in Alltagskleidung. */
export function plainFigureGeometry(shirt: number, trousers: number, more: Partial<StaffLook> = {}): THREE.BufferGeometry {
  return crowdGeometry(lookOf({ top: "tee", shirt, accent: 0xf4f0d8, trousers, ...more }, 0));
}

/** Fallschirmspringer: Arme oben an den Steuerleinen, Beine leicht angewinkelt. */
export function skydiverGeometry(): THREE.BufferGeometry {
  const arm: Limb = { a: 2.75, bend: 0.2, out: 0.3 };
  const handle = held([box(0, -0.01, 0, 0.12, 0.034, 0.034, 0xe2452b)]);
  const look = lookOf({ top: "jacket", shirt: 0xd9472f, accent: 0xf7ecd2, trousers: 0x26394d, skin: 0xe9cfa6, hair: 0x4a3426, style: "short", hat: "helmet", hatColor: 0xf2b33d, extra: ["backpack"] }, 0);
  return crowdGeometry(look, { legs: [{ a: 0.35, bend: 0.75 }, { a: 0.12, bend: 0.5 }], arms: [arm, arm], lean: 0.06, lift: 0 }, [handle, handle?.clone() ?? null]);
}

export type RangerPose = "idle" | "walkL" | "walkR" | "stepL" | "stepR" | "tend" | "tend2";

/** Ranger im Gehege mit Futtereimer und Klemmbrett, als gebackene Posen für die Instanzen. */
export function rangerGeometry(pose: RangerPose): THREE.BufferGeometry {
  const stride = { walkL: 1, stepL: 0.45, walkR: -1, stepR: -0.45 }[pose as string] ?? 0;
  const tend = pose === "tend" || pose === "tend2";
  const raise = pose === "tend2" ? 0.24 : 0;
  // Beim Durchschwingen (step) ist das vordere Knie angehoben
  const passing = Math.abs(stride) > 0 && Math.abs(stride) < 1 ? 0.55 : 0;
  const leg = (s: number): Limb => ({ a: s * 0.46 + (s > 0 ? passing * 0.35 : 0), bend: 0.08 + (s > 0 ? passing : s < -0.9 ? 0.34 : 0) });
  return crowdGeometry(
    lookOf({ ...STAFF_LOOKS.ranger, skin: 0xe6c89e, hair: 0x4a3426, style: "short" }, 0),
    {
      legs: [leg(-stride), leg(stride)],
      arms: tend ? [{ a: 0.45, bend: 1.15, out: 0.1 }, { a: 0.75 + raise, bend: 0.5 + raise, out: 0.05 }] : [{ a: stride * 0.3, bend: 1.0, out: 0.12 }, { a: -stride * 0.36 + 0.05, bend: 0.3, out: 0.14 }],
      lean: tend ? 0.2 : 0.05,
      lift: 0,
    } satisfies FigurePose,
    [held(CLIPBOARD), held(tend ? bucket(1.45 + raise * 2) : BUCKET)],
  );
}

export interface ArticulatedStaffRig {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  /** Mitte der rechten Hand, z. B. für den Besen. */
  hand: THREE.Object3D;
  size: number;
}

let staffCounter = 0;
export type StaffAnimMode = "idle" | "walk" | "tend" | "sweep" | "wrench" | "alert";

export function buildArticulatedStaffRig(
  staff: StaffLook,
  material: THREE.Material,
  opts?: { castShadow?: boolean; leftHandParts?: Part[]; rightHandParts?: Part[] },
): ArticulatedStaffRig {
  // Jede neue Arbeitskraft bekommt eigene Haut, Haare und Frisur.
  const { body: shape, palette } = lookOf(staff, staffCounter++);
  const joints = crowdJoints(shape, palette);
  const k = crowdScale(shape);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const joint = (parent: THREE.Object3D, x: number, y: number, list: (THREE.BufferGeometry | null)[]): THREE.Group => {
    const group = new THREE.Group();
    group.position.set(x, y, 0);
    const parts = list.filter((geo): geo is THREE.BufferGeometry => geo !== null);
    const mesh = new THREE.Mesh(parts.length > 1 ? mergeShapes(parts) : parts[0]!, material);
    mesh.castShadow = opts?.castShadow ?? false;
    group.add(mesh);
    parent.add(group);
    return group;
  };
  const hip = (CROWD.thigh + CROWD.shin) * k.legs + CROWD.ankle;
  joints.head.translate(0, CROWD.headY, 0);
  joint(body, 0, hip, [joints.seat, joints.trunk, joints.head, joints.skirt]);
  const legs = ([-1, 1] as const).map((side, n) => {
    const leg = joint(body, side * CROWD.hipX * shape.wide, hip, [joints.thigh[n]!]);
    joints.foot[n]!.rotateY(side * 0.12).translate(0, -CROWD.shin * k.legs, 0);
    return [leg, joint(leg, 0, -CROWD.thigh * k.legs, [joints.shin[n]!, joints.foot[n]!])] as const;
  });
  const arms = ([-1, 1] as const).map((side, n) => {
    const arm = joint(body, side * CROWD.shoulderX * shape.wide, hip + CROWD.shoulderY, [joints.upper[n]!]);
    const elbow = joint(arm, 0, -CROWD.upper * k.arms, [joints.fore[n]!, held(side === -1 ? opts?.leftHandParts : opts?.rightHandParts)]);
    elbow.rotation.x = -0.2;
    return [arm, elbow] as const;
  });
  const hand = new THREE.Object3D();
  hand.position.set(0, -CROWD.fore - 0.035, 0.012);
  arms[1]![1].add(hand);
  root.scale.setScalar(shape.size);
  return { root, body, leftLeg: legs[0]![0], leftKnee: legs[0]![1], rightLeg: legs[1]![0], rightKnee: legs[1]![1], leftArm: arms[0]![0], leftElbow: arms[0]![1], rightArm: arms[1]![0], rightElbow: arms[1]![1], hand, size: shape.size };
}

/** Park-Ranger mit Weste, Rucksack, Hut, Futtereimer und Klemmbrett. */
export function buildArticulatedRangerRig(material: THREE.Material, castShadow = false): ArticulatedStaffRig {
  return buildArticulatedStaffRig(STAFF_LOOKS.ranger, material, { castShadow, rightHandParts: BUCKET, leftHandParts: CLIPBOARD });
}

/** Stadtpolizei in Uniform mit Funkgerät und Signalkelle. */
export function buildArticulatedPoliceRig(material: THREE.Material, castShadow = false): ArticulatedStaffRig {
  return buildArticulatedStaffRig(STAFF_LOOKS.police, material, { castShadow, rightHandParts: PADDLE });
}

const legReach = (leg: THREE.Group, knee: THREE.Group): number =>
  CROWD.thigh * (1 - Math.cos(leg.rotation.x)) + CROWD.shin * (1 - Math.cos(leg.rotation.x + knee.rotation.x));

/** Beine, Arme und Körper für Laufen, Stehen oder Arbeiten. */
export function animateStaffRig(rig: ArticulatedStaffRig, phase: number, walking: boolean, mode: StaffAnimMode = walking ? "walk" : "idle"): void {
  if (walking || mode === "walk") {
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    rig.leftLeg.rotation.x = s * 0.5;
    rig.rightLeg.rotation.x = -s * 0.5;
    // Das Bein, das gerade nach vorn schwingt, hebt das Knie
    rig.leftKnee.rotation.x = 0.07 + Math.max(0, -c) * 0.8;
    rig.rightKnee.rotation.x = 0.07 + Math.max(0, c) * 0.8;
    rig.leftArm.rotation.set(-s * 0.46, 0, -0.1);
    rig.rightArm.rotation.set(s * 0.46, 0, 0.1);
    rig.leftElbow.rotation.x = -0.32 - Math.max(0, s) * 0.3;
    rig.rightElbow.rotation.x = -0.32 - Math.max(0, -s) * 0.3;
    // Standfuß bleibt am Boden
    rig.body.position.y = -Math.min(legReach(rig.leftLeg, rig.leftKnee), legReach(rig.rightLeg, rig.rightKnee));
    rig.body.rotation.set(0.045, s * 0.055, s * 0.025);
    return;
  }
  const breath = Math.sin(phase * 0.45);
  rig.leftLeg.rotation.x = 0;
  rig.rightLeg.rotation.x = 0;
  rig.leftKnee.rotation.x = 0.03;
  rig.rightKnee.rotation.x = 0.03;
  rig.body.position.y = breath * 0.004;
  rig.body.rotation.set(0, 0, 0);
  const arms = (la: number, lb: number, lo: number, ra: number, rb: number, ro: number): void => {
    rig.leftArm.rotation.set(-la, 0, -lo);
    rig.leftElbow.rotation.x = -lb;
    rig.rightArm.rotation.set(-ra, 0, ro);
    rig.rightElbow.rotation.x = -rb;
  };
  if (mode === "sweep") {
    const sw = Math.sin(phase * 1.4);
    rig.body.rotation.set(0.1 + sw * 0.03, sw * 0.14, sw * 0.03);
    arms(0.5 + sw * 0.18, 1.0, -0.15, 0.6 - sw * 0.25, 0.75 + sw * 0.15, 0.05);
  } else if (mode === "wrench") {
    const wr = Math.sin(phase * 1.8);
    rig.body.rotation.set(0.14 + wr * 0.03, 0, 0);
    arms(0.35, 0.7, 0.1, 0.75 - wr * 0.28, 0.85 - wr * 0.25, 0.02);
  } else if (mode === "alert") {
    arms(0.15, 0.45, 0.12, 2.0 - Math.sin(phase * 1.3) * 0.16, 0.45, 0.14);
  } else if (mode === "tend") {
    const td = Math.sin(phase * 0.9);
    rig.body.rotation.set(0.12 + td * 0.04, 0, 0);
    arms(0.4, 1.0, 0.08, 0.7 - td * 0.2, 0.5, 0.06);
  } else {
    arms(0.04 - breath * 0.03, 0.26, 0.1, 0.04 + breath * 0.03, 0.26, 0.1);
  }
}

const reachFrom = new THREE.Vector3();
const reachTo = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
/** Stellt einen langen Stiel (Ursprung unten) so, dass er vom Bodenpunkt durch die rechte Hand geht. */
export function leanPole(rig: ArticulatedStaffRig, pole: THREE.Object3D, x: number, y: number, z: number): void {
  rig.root.updateMatrixWorld(true);
  rig.hand.getWorldPosition(reachTo);
  rig.root.worldToLocal(reachTo);
  reachFrom.set(x, y, z);
  pole.position.copy(reachFrom);
  pole.quaternion.setFromUnitVectors(UP, reachTo.sub(reachFrom).normalize());
}

