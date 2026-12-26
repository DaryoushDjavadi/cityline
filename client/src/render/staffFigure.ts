/**
 * 0.143: Park-Personal als richtige Figuren — Schuhe, Hosenbeine, Gürtel, Oberkörper mit Schultern,
 * Arme mit Händen, Hals, Gesicht und Rollen-Kopfbedeckung.
 * 0.171: Schlanke, maßstabsgetreue Proportionen passend zu den normalen Parkbesuchern (Höhe ~1,58 m,
 * schlanker Oberkörper & Kopf statt klobiger Klötzchen-Silhouette).
 */
import * as THREE from "three";
import { ballPart as ball, box, compose, cylPart as cyl, type Part } from "./models.ts";

export interface StaffLook {
  trousers: number;
  shirt: number;
  shoes?: number;
  skin?: number;
  hair?: number;
  belt?: number;
  /** Frisur/Bart: ohne Angabe die bisherige Kurzhaarfrisur. */
  style?: "short" | "long" | "bun" | "beard";
  /** Kopfbedeckung: Schirmmütze, Schutzhelm, Zylinder, breitkrempiger Ranger-Hut oder keine. */
  hat?: { kind: "cap" | "helmet" | "tophat" | "ranger"; color: number; band?: number } | null;
  /** Wenn true, werden Arme weggelassen (Figur hängt eigene animierte Arm-Gruppen an). */
  skipArms?: boolean;
  /** Wenn true, werden Beine/Schuhe weggelassen (Figur hängt eigene animierte Bein-Gruppen an). */
  skipLegs?: boolean;
  /** Extra Uniform-Teile (Weste, Streifen, Fliege, Namensschild, Rucksack …). */
  extra?: Part[];
}

export function staffFigureParts(look: StaffLook): Part[] {
  const skin = look.skin ?? 0xe9cfa6;
  const shoes = look.shoes ?? 0x2c2420;
  const hair = look.hair ?? 0x4a3426;
  const belt = look.belt ?? 0x3a2e26;
  const parts: Part[] = [
    ...(look.skipLegs ? [] : [
      // Schuhe (schlank & natürlich proportioniert)
      box(-0.075, 0.04, 0.03, 0.105, 0.08, 0.21, shoes),
      box(0.075, 0.04, 0.03, 0.105, 0.08, 0.21, shoes),
      // Schlanke Hosenbeine
      cyl(-0.075, 0.39, 0, 0.056, 0.66, look.trousers),
      cyl(0.075, 0.39, 0, 0.056, 0.66, look.trousers),
    ]),
    // Hüfte
    box(0, 0.75, 0, 0.26, 0.14, 0.16, look.trousers),
    // Gürtel mit Schnalle
    box(0, 0.83, 0, 0.275, 0.045, 0.175, belt),
    box(0, 0.83, 0.09, 0.055, 0.038, 0.015, 0xd8b45a),
    // Schlanker Oberkörper und natürliche Schultern
    box(0, 1.06, 0, 0.28, 0.42, 0.165, look.shirt),
    ball(-0.145, 1.22, 0, 0.068, look.shirt),
    ball(0.145, 1.22, 0, 0.068, look.shirt),
    // Hals, Kopf, Gesicht (passend zu Besucher-Proportionen)
    cyl(0, 1.29, 0, 0.046, 0.075, skin),
    ball(0, 1.42, 0, 0.118, skin),
    ball(-0.112, 1.42, 0, 0.026, skin),
    ball(0.112, 1.42, 0, 0.026, skin),
    ball(-0.04, 1.44, 0.108, 0.015, 0x2c2420),
    ball(0.04, 1.44, 0.108, 0.015, 0x2c2420),
    ball(0, 1.405, 0.118, 0.019, 0xdcb48e),
    box(0, 1.365, 0.106, 0.046, 0.011, 0.014, 0xb0705a),
  ];
  if (!look.skipArms) {
    parts.push(
      cyl(-0.18, 1.02, 0, 0.042, 0.42, look.shirt),
      cyl(0.18, 1.02, 0, 0.042, 0.42, look.shirt),
      ball(-0.18, 0.79, 0.008, 0.042, skin),
      ball(0.18, 0.79, 0.008, 0.042, skin),
    );
  }
  if (!look.hat) {
    parts.push(ball(0, 1.47, -0.015, 0.12, hair, 0.12));
  } else if (look.hat.kind === "cap") {
    parts.push(ball(-0.08, 1.41, -0.055, 0.042, hair), ball(0.08, 1.41, -0.055, 0.042, hair));
    parts.push(
      ball(0, 1.485, -0.008, 0.125, look.hat.color, 0.12),
      box(0, 1.48, 0.115, 0.16, 0.018, 0.095, look.hat.color),
    );
  } else if (look.hat.kind === "tophat") {
    parts.push(ball(-0.085, 1.41, -0.05, 0.044, hair), ball(0.085, 1.41, -0.05, 0.044, hair), ball(0, 1.43, -0.095, 0.054, hair));
    parts.push(
      cyl(0, 1.52, 0, 0.185, 0.022, look.hat.color),
      cyl(0, 1.555, 0, 0.13, 0.048, look.hat.band ?? 0xe2b15a),
      cyl(0, 1.67, 0, 0.122, 0.19, look.hat.color),
      cyl(0, 1.765, 0, 0.128, 0.018, look.hat.color),
    );
  } else if (look.hat.kind === "ranger") {
    parts.push(ball(-0.08, 1.41, -0.055, 0.042, hair), ball(0.08, 1.41, -0.055, 0.042, hair), ball(0, 1.425, -0.095, 0.05, hair));
    parts.push(
      cyl(0, 1.505, 0, 0.24, 0.024, look.hat.color),
      cyl(0, 1.535, 0, 0.135, 0.038, look.hat.band ?? 0x3b2a1c),
      cyl(0, 1.6, 0, 0.122, 0.11, look.hat.color),
      box(0, 1.645, 0, 0.11, 0.028, 0.175, look.hat.color),
      box(0, 1.545, 0.138, 0.044, 0.044, 0.015, 0xf2c848),
    );
  } else {
    parts.push(ball(-0.08, 1.41, -0.055, 0.042, hair), ball(0.08, 1.41, -0.055, 0.042, hair));
    parts.push(
      ball(0, 1.495, 0, 0.138, look.hat.color, 0.15),
      cyl(0, 1.475, 0.008, 0.165, 0.022, look.hat.color),
      box(0, 1.565, 0, 0.028, 0.036, 0.20, look.hat.color),
    );
  }
  // Details: Kragen, Brusttasche, Brauen, Stiefelsohlen
  parts.push(
    box(-0.04, 1.262, 0.082, 0.06, 0.03, 0.02, 0xf4f0e4, { rz: -0.35 }),
    box(0.04, 1.262, 0.082, 0.06, 0.03, 0.02, 0xf4f0e4, { rz: 0.35 }),
    box(-0.07, 1.13, 0.086, 0.07, 0.012, 0.012, belt),
    box(-0.042, 1.466, 0.106, 0.038, 0.01, 0.012, hair),
    box(0.042, 1.466, 0.106, 0.038, 0.01, 0.012, hair),
  );
  if (!look.skipLegs) parts.push(box(-0.075, 0.008, 0.035, 0.115, 0.018, 0.225, 0x17120f), box(0.075, 0.008, 0.035, 0.115, 0.018, 0.225, 0x17120f));
  if (look.style === "long") {
    parts.push(box(0, 1.37, -0.095, 0.2, 0.17, 0.06, hair), box(-0.11, 1.38, -0.025, 0.035, 0.15, 0.085, hair), box(0.11, 1.38, -0.025, 0.035, 0.15, 0.085, hair));
  } else if (look.style === "bun") {
    parts.push(ball(0, 1.43, -0.145, 0.06, hair));
  } else if (look.style === "beard") {
    parts.push(ball(0, 1.36, 0.052, 0.075, hair, 0.05), box(0, 1.385, 0.114, 0.066, 0.016, 0.016, hair));
  }
  if (look.extra) parts.push(...look.extra);
  return parts;
}

export type RangerPose = "idle" | "walkL" | "walkR" | "stepL" | "stepR" | "tend" | "tend2";

/**
 * 0.165 / 0.171: Schlanker Gehege-Ranger passend zur Besuchergröße — Khaki-Uniformhemd mit Weste &
 * Gold-Abzeichen, olivgrüne Arbeitshose, Safari-Hut, kompakter Rucksack, Futtereimer & Klemmbrett.
 */
export function rangerFigureParts(pose: RangerPose = "idle"): Part[] {
  const skin = 0xe6c89e;
  const shirt = 0xc8b27c;
  const olive = 0x3b5332;
  const vest = 0x4d6b3e;
  const boots = 0x462f1e;
  const belt = 0x3a281a;
  const hatColor = 0x8e6b40;
  const hair = 0x4a3426;

  const stride = pose === "walkL" ? 1 : pose === "walkR" ? -1 : pose === "stepL" ? 0.55 : pose === "stepR" ? -0.55 : 0;
  const legSwing = stride * 0.46;
  const footZ = stride * 0.17;
  const tend = pose === "tend" || pose === "tend2";
  // tend2: Arme ein Stück höher, für die Bewegung beim Füttern.
  const raise = pose === "tend2" ? 0.07 : 0;

  const parts: Part[] = [
    box(-0.075, 0.04, 0.03 + footZ, 0.11, 0.08, 0.22, boots),
    box(0.075, 0.04, 0.03 - footZ, 0.11, 0.08, 0.22, boots),
    cyl(-0.075, 0.39, footZ * 0.45, 0.058, 0.66, olive, { rx: legSwing }),
    cyl(0.075, 0.39, -footZ * 0.45, 0.058, 0.66, olive, { rx: -legSwing }),
    box(0, 0.75, 0, 0.27, 0.14, 0.165, olive),
    box(0, 0.83, 0, 0.285, 0.048, 0.18, belt),
    box(0, 0.83, 0.095, 0.06, 0.04, 0.018, 0xf2c848),
    box(-0.155, 0.8, 0.015, 0.06, 0.09, 0.085, 0x5c3e26),
    box(0, 1.06, 0, 0.285, 0.42, 0.17, shirt),
    box(-0.1, 1.05, 0.015, 0.105, 0.38, 0.18, vest),
    box(0.1, 1.05, 0.015, 0.105, 0.38, 0.18, vest),
    box(0, 1.05, -0.015, 0.28, 0.38, 0.15, vest),
    box(-0.082, 1.11, 0.108, 0.065, 0.065, 0.016, 0x3b5332),
    box(0.082, 1.11, 0.108, 0.065, 0.065, 0.016, 0x3b5332),
    ball(0.082, 1.165, 0.112, 0.028, 0xf4cc44),
    cyl(0, 1.26, 0, 0.085, 0.045, olive),
    ball(-0.145, 1.22, 0, 0.068, shirt),
    ball(0.145, 1.22, 0, 0.068, shirt),
    // Kompakter Feld-Rucksack mit Schlafrolle
    box(0, 1.05, -0.145, 0.22, 0.28, 0.12, 0x526b3c),
    box(0, 0.98, -0.205, 0.17, 0.11, 0.04, 0x3d522c),
    cyl(0, 1.21, -0.145, 0.045, 0.25, 0xd8c494, { rz: Math.PI / 2 }),
    // Hals, Kopf, Gesicht
    cyl(0, 1.29, 0, 0.046, 0.075, skin),
    ball(0, 1.42, 0, 0.118, skin),
    ball(-0.112, 1.42, 0, 0.026, skin),
    ball(0.112, 1.42, 0, 0.026, skin),
    ball(-0.04, 1.44, 0.108, 0.015, 0x2c2420),
    ball(0.04, 1.44, 0.108, 0.015, 0x2c2420),
    ball(0, 1.405, 0.118, 0.019, 0xdcb48e),
    box(0, 1.365, 0.106, 0.046, 0.011, 0.014, 0xb0705a),
    // Breitkrempiger Park-Ranger-Hut
    ball(-0.08, 1.41, -0.055, 0.042, hair),
    ball(0.08, 1.41, -0.055, 0.042, hair),
    ball(0, 1.425, -0.095, 0.05, hair),
    cyl(0, 1.505, 0, 0.25, 0.024, hatColor),
    cyl(0, 1.535, 0, 0.14, 0.038, 0x3b2a1c),
    cyl(0, 1.6, 0, 0.125, 0.115, hatColor),
    box(0, 1.65, 0, 0.11, 0.028, 0.18, hatColor),
    box(0, 1.545, 0.142, 0.046, 0.046, 0.016, 0xf4cc44),
  ];

  const rArmRx = tend ? -0.9 - raise * 4 : -legSwing * 0.65;
  const lArmRx = tend ? -0.52 : legSwing * 0.65;
  parts.push(
    cyl(0.185, 1.02, tend ? 0.09 : 0, 0.043, 0.41, shirt, { rx: rArmRx }),
    cyl(-0.185, 1.02, tend ? 0.06 : 0, 0.043, 0.41, shirt, { rx: lArmRx }),
    ball(0.185, tend ? 0.89 + raise : 0.79, tend ? 0.22 : -footZ * 0.35, 0.042, skin),
    ball(-0.185, tend ? 0.89 : 0.79, tend ? 0.16 : footZ * 0.35, 0.042, skin),
    cyl(0.21, tend ? 0.78 + raise : 0.66, tend ? 0.26 : -footZ * 0.35 + 0.03, 0.082, 0.18, 0x9aa6b2, { rx: tend ? 0.5 : 0 }),
    cyl(0.21, tend ? 0.84 + raise : 0.74, tend ? 0.29 : -footZ * 0.35 + 0.03, 0.072, 0.045, 0xe8c454, { rx: tend ? 0.5 : 0 }),
    box(-0.20, tend ? 0.92 : 0.81, tend ? 0.2 : footZ * 0.35 + 0.07, 0.028, 0.16, 0.13, 0x8a5a32, { rx: -0.45, ry: 0.25 }),
    box(-0.19, tend ? 0.93 : 0.82, tend ? 0.21 : footZ * 0.35 + 0.08, 0.012, 0.13, 0.1, 0xf6f0dc, { rx: -0.45, ry: 0.25 }),
  );
  return parts;
}

/**
 * 0.167 / 0.171: Schlanker Stadt-Polizist passend zur Besuchergröße — dunkelblaue Polizei-Uniform,
 * Schirmmütze mit silbernem Emblem, Brustmarke, Schulterklappen, Funkgerät und Signalkelle.
 */
export function policeFigureParts(raisedArm = false): Part[] {
  const navy = 0x1a2c4e;
  const darkNavy = 0x111d36;
  const lightShirt = 0x9ec0e6;
  const silver = 0xe4ebf2;
  const belt = 0x1e1d22;
  const skin = 0xe9cfa6;
  const parts = staffFigureParts({
    trousers: darkNavy,
    shirt: navy,
    shoes: 0x18181c,
    belt,
    skin,
    skipArms: true,
    hat: { kind: "cap", color: navy },
    extra: [
      box(0, 1.19, 0.088, 0.095, 0.11, 0.018, lightShirt),
      box(0, 1.13, 0.095, 0.03, 0.18, 0.014, darkNavy),
      box(-0.12, 1.255, 0, 0.075, 0.02, 0.065, silver),
      box(0.12, 1.255, 0, 0.075, 0.02, 0.065, silver),
      ball(0.08, 1.15, 0.096, 0.03, silver),
      box(-0.08, 1.14, 0.092, 0.06, 0.04, 0.014, 0x263f6e),
      cyl(0, 1.505, 0, 0.14, 0.03, silver),
      box(0, 1.485, 0.125, 0.165, 0.018, 0.098, 0x14161a),
      ball(0, 1.53, 0.132, 0.028, silver),
      box(-0.16, 0.82, 0.02, 0.05, 0.095, 0.045, 0x22252b),
      cyl(-0.16, 0.91, 0.02, 0.008, 0.095, 0x181a1e),
      cyl(-0.18, 1.02, 0, 0.042, 0.42, navy),
      ball(-0.18, 0.79, 0.008, 0.042, skin),
    ],
  });
  if (raisedArm) {
    parts.push(
      cyl(0.185, 1.23, 0.10, 0.042, 0.40, navy, { rx: -1.1 }),
      ball(0.185, 1.35, 0.25, 0.042, skin),
      cyl(0.185, 1.48, 0.28, 0.016, 0.24, 0x2a2d34),
      cyl(0.185, 1.66, 0.28, 0.11, 0.032, 0xf6f2e8, { rx: Math.PI / 2 }),
      cyl(0.185, 1.66, 0.285, 0.068, 0.038, 0xd83b32, { rx: Math.PI / 2 }),
    );
  } else {
    parts.push(
      cyl(0.18, 1.02, 0.03, 0.042, 0.42, navy, { rx: -0.22 }),
      ball(0.18, 0.8, 0.09, 0.042, skin),
      cyl(0.18, 0.88, 0.18, 0.015, 0.22, 0x2a2d34, { rx: 0.7 }),
      cyl(0.18, 1.0, 0.27, 0.095, 0.028, 0xf6f2e8, { rx: Math.PI / 2 }),
      cyl(0.18, 1.0, 0.275, 0.06, 0.034, 0xd83b32, { rx: Math.PI / 2 }),
    );
  }
  return parts;
}


export interface ArticulatedStaffRig {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
}

const STAFF_SKINS = [0xe9cfa6, 0xf2ceb2, 0xd8a882, 0xb98058, 0x8d5a3b, 0x6a432c];
const STAFF_HAIRS = [0x4a3426, 0x1a1512, 0x7c4728, 0xdfb563, 0xb5651d, 0x8e8a84];
const STAFF_STYLES = ["short", "long", "bun", "beard"] as const;
let staffCounter = 0;

export type StaffAnimMode = "idle" | "walk" | "tend" | "sweep" | "wrench" | "alert";

/**
 * 0.173: Articulated staff rig with real hip-pivoted legs and shoulder-pivoted arms
 * so Rangers, Janitors, Mechanics and Police have smooth, natural walking and working animations.
 */
export function buildArticulatedStaffRig(
  look: StaffLook,
  material: THREE.Material,
  opts?: { castShadow?: boolean; leftHandParts?: Part[]; rightHandParts?: Part[] },
): ArticulatedStaffRig {
  // Jede neue Arbeitskraft bekommt eigene Haut, Haare und Frisur.
  const who = staffCounter++;
  look = {
    ...look,
    skin: look.skin ?? STAFF_SKINS[who % STAFF_SKINS.length]!,
    hair: look.hair ?? STAFF_HAIRS[(who * 3 + 1) % STAFF_HAIRS.length]!,
    style: look.style ?? STAFF_STYLES[(who * 5 + 2) % STAFF_STYLES.length]!,
  };
  const skin = look.skin!;
  const shoes = look.shoes ?? 0x2c2420;
  const cast = !!opts?.castShadow;

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const torsoMesh = new THREE.Mesh(compose(staffFigureParts({ ...look, skipArms: true, skipLegs: true })), material);
  torsoMesh.castShadow = cast;
  body.add(torsoMesh);

  const makeLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.075, 0.72, 0);
    const mesh = new THREE.Mesh(compose([
      cyl(0, -0.33, 0, 0.056, 0.66, look.trousers),
      box(0, -0.68, 0.03, 0.105, 0.08, 0.21, shoes),
    ]), material);
    mesh.castShadow = cast;
    pivot.add(mesh);
    body.add(pivot);
    return pivot;
  };

  const makeArm = (side: -1 | 1, handParts?: Part[]): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.18, 1.21, 0);
    const armParts: Part[] = [
      cyl(0, -0.19, 0, 0.042, 0.42, look.shirt),
      ball(0, -0.42, 0.008, 0.042, skin),
      ...(handParts ?? []),
    ];
    const mesh = new THREE.Mesh(compose(armParts), material);
    mesh.castShadow = cast;
    pivot.add(mesh);
    body.add(pivot);
    return pivot;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  const leftArm = makeArm(-1, opts?.leftHandParts);
  const rightArm = makeArm(1, opts?.rightHandParts);

  return { root, body, leftLeg, rightLeg, leftArm, rightArm };
}

/** 0.173: Articulated Park Ranger with khaki shirt, olive vest, backpack, safari hat, bucket & clipboard. */
export function buildArticulatedRangerRig(material: THREE.Material, castShadow = false): ArticulatedStaffRig {
  const shirt = 0xc8b27c;
  const olive = 0x3b5332;
  const vest = 0x4d6b3e;
  const boots = 0x462f1e;
  return buildArticulatedStaffRig(
    {
      trousers: olive,
      shirt,
      shoes: boots,
      belt: 0x3a281a,
      hat: { kind: "ranger", color: 0x8e6b40, band: 0x3b2a1c },
      extra: [
        box(-0.155, 0.8, 0.015, 0.06, 0.09, 0.085, 0x5c3e26),
        box(-0.1, 1.05, 0.015, 0.105, 0.38, 0.18, vest),
        box(0.1, 1.05, 0.015, 0.105, 0.38, 0.18, vest),
        box(0, 1.05, -0.015, 0.28, 0.38, 0.15, vest),
        box(-0.082, 1.11, 0.108, 0.065, 0.065, 0.016, olive),
        box(0.082, 1.11, 0.108, 0.065, 0.065, 0.016, olive),
        ball(0.082, 1.165, 0.112, 0.028, 0xf4cc44),
        cyl(0, 1.26, 0, 0.085, 0.045, olive),
        // Field backpack & sleeping roll
        box(0, 1.05, -0.145, 0.22, 0.28, 0.12, 0x526b3c),
        box(0, 0.98, -0.205, 0.17, 0.11, 0.04, 0x3d522c),
        cyl(0, 1.21, -0.145, 0.045, 0.25, 0xd8c494, { rz: Math.PI / 2 }),
      ],
    },
    material,
    {
      castShadow,
      rightHandParts: [
        cyl(0.025, -0.54, 0.03, 0.082, 0.18, 0x9aa6b2),
        cyl(0.025, -0.46, 0.03, 0.072, 0.045, 0xe8c454),
      ],
      leftHandParts: [
        box(-0.02, -0.39, 0.07, 0.028, 0.16, 0.13, 0x8a5a32, { rx: -0.45, ry: 0.25 }),
        box(-0.01, -0.38, 0.08, 0.012, 0.13, 0.1, 0xf6f0dc, { rx: -0.45, ry: 0.25 }),
      ],
    },
  );
}

/** 0.173: Articulated City Police officer with dark-blue uniform, silver badge, radio & Signalkelle. */
export function buildArticulatedPoliceRig(material: THREE.Material, castShadow = false): ArticulatedStaffRig {
  const navy = 0x1a2c4e;
  const darkNavy = 0x111d36;
  const lightShirt = 0x9ec0e6;
  const silver = 0xe4ebf2;
  return buildArticulatedStaffRig(
    {
      trousers: darkNavy,
      shirt: navy,
      shoes: 0x18181c,
      belt: 0x1e1d22,
      hat: { kind: "cap", color: navy },
      extra: [
        box(0, 1.19, 0.088, 0.095, 0.11, 0.018, lightShirt),
        box(0, 1.13, 0.095, 0.03, 0.18, 0.014, darkNavy),
        box(-0.12, 1.255, 0, 0.075, 0.02, 0.065, silver),
        box(0.12, 1.255, 0, 0.075, 0.02, 0.065, silver),
        ball(0.08, 1.15, 0.096, 0.03, silver),
        box(-0.08, 1.14, 0.092, 0.06, 0.04, 0.014, 0x263f6e),
        cyl(0, 1.505, 0, 0.14, 0.03, silver),
        box(0, 1.485, 0.125, 0.165, 0.018, 0.098, 0x14161a),
        ball(0, 1.53, 0.132, 0.028, silver),
        box(-0.16, 0.82, 0.02, 0.05, 0.095, 0.045, 0x22252b),
        cyl(-0.16, 0.91, 0.02, 0.008, 0.095, 0x181a1e),
      ],
    },
    material,
    {
      castShadow,
      rightHandParts: [
        cyl(0, -0.52, 0.11, 0.015, 0.22, 0x2a2d34, { rx: 0.7 }),
        cyl(0, -0.62, 0.21, 0.095, 0.028, 0xf6f2e8, { rx: Math.PI / 2 }),
        cyl(0, -0.62, 0.215, 0.06, 0.034, 0xd83b32, { rx: Math.PI / 2 }),
      ],
    },
  );
}

/** 0.173: Drive smooth leg/arm stride or idle/work animation on an ArticulatedStaffRig. */
export function animateStaffRig(rig: ArticulatedStaffRig, phase: number, walking: boolean, mode: StaffAnimMode = walking ? "walk" : "idle"): void {
  if (walking || mode === "walk") {
    const s = Math.sin(phase);
    const bounce = Math.abs(s) * 0.048;
    rig.leftLeg.rotation.x = s * 0.56;
    rig.rightLeg.rotation.x = -s * 0.56;
    rig.leftArm.rotation.x = -s * 0.44;
    rig.rightArm.rotation.x = s * 0.44;
    rig.leftArm.rotation.z = 0.04;
    rig.rightArm.rotation.z = -0.04;
    rig.body.position.y = bounce;
    rig.body.rotation.set(0.045, s * 0.055, s * 0.032);
    return;
  }
  rig.leftLeg.rotation.x = 0;
  rig.rightLeg.rotation.x = 0;
  const breath = Math.sin(phase * 0.45);
  rig.body.position.y = breath * 0.008;
  rig.body.rotation.set(0, 0, 0);
  if (mode === "sweep") {
    const sw = Math.sin(phase * 1.4);
    rig.body.rotation.set(0.08 + sw * 0.03, sw * 0.14, sw * 0.04);
    rig.rightArm.rotation.set(-0.55 + sw * 0.35, 0, -0.15 + sw * 0.2);
    rig.leftArm.rotation.set(-0.25 - sw * 0.18, 0, 0.08);
  } else if (mode === "wrench") {
    const wr = Math.sin(phase * 1.8);
    rig.body.rotation.set(0.12 + wr * 0.03, 0, 0);
    rig.rightArm.rotation.set(-0.95 + wr * 0.42, 0, -0.12);
    rig.leftArm.rotation.set(-0.35, 0, 0.12);
  } else if (mode === "alert") {
    rig.rightArm.rotation.set(-1.95 + Math.sin(phase * 1.3) * 0.16, 0, -0.12);
    rig.leftArm.rotation.set(-0.18, 0, 0.08);
  } else if (mode === "tend") {
    const td = Math.sin(phase * 0.9);
    rig.body.rotation.set(0.1 + td * 0.04, 0, 0);
    rig.rightArm.rotation.set(-0.75 + td * 0.2, 0, -0.06);
    rig.leftArm.rotation.set(-0.45, 0, 0.06);
  } else {
    rig.leftArm.rotation.set(breath * 0.04, 0, 0.05);
    rig.rightArm.rotation.set(-breath * 0.04, 0, -0.05);
  }
}
