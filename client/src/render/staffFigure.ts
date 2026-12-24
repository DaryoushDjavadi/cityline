/**
 * 0.143: Park-Personal als richtige kleine Figuren statt Klötzchen — Schuhe, Hosenbeine, Gürtel, Oberkörper
 * mit Schultern, Arme mit Händen, Hals, Gesicht mit Augen und Nase, Ohren und Rollen-Kopfbedeckung.
 * 0.149: Erweitert um Zylinder (Straßenkünstler) und optionale abnehmbare Arme für echte Animationen.
 * 0.165: Eigener breitkrempiger Ranger-Hut + komplette Park-Ranger-Figur (Uniform, Abzeichen, Rucksack,
 * Futtereimer & Klemmbrett) mit Geh- und Pflege-Posen für die Gehege.
 */
import { ballPart as ball, box, cylPart as cyl, type Part } from "./models.ts";

export interface StaffLook {
  trousers: number;
  shirt: number;
  shoes?: number;
  skin?: number;
  hair?: number;
  belt?: number;
  /** Kopfbedeckung: Schirmmütze, Schutzhelm, Zylinder, breitkrempiger Ranger-Hut oder keine. */
  hat?: { kind: "cap" | "helmet" | "tophat" | "ranger"; color: number; band?: number } | null;
  /** Wenn true, werden Arme weggelassen (Figur hängt eigene animierte Arm-Gruppen an). */
  skipArms?: boolean;
  /** Extra Uniform-Teile (Weste, Streifen, Fliege, Namensschild, Rucksack …). */
  extra?: Part[];
}

export function staffFigureParts(look: StaffLook): Part[] {
  const skin = look.skin ?? 0xe9cfa6;
  const shoes = look.shoes ?? 0x2c2420;
  const hair = look.hair ?? 0x4a3426;
  const belt = look.belt ?? 0x3a2e26;
  const parts: Part[] = [
    // Schuhe (vorne etwas länger)
    box(-0.12, 0.05, 0.04, 0.17, 0.1, 0.3, shoes),
    box(0.12, 0.05, 0.04, 0.17, 0.1, 0.3, shoes),
    // Hosenbeine
    cyl(-0.12, 0.36, 0, 0.095, 0.56, look.trousers),
    cyl(0.12, 0.36, 0, 0.095, 0.56, look.trousers),
    box(0, 0.66, 0, 0.42, 0.16, 0.24, look.trousers),
    // Gürtel mit Schnalle
    box(0, 0.75, 0, 0.44, 0.06, 0.26, belt),
    box(0, 0.75, 0.135, 0.08, 0.05, 0.02, 0xd8b45a),
    // Oberkörper und Schultern
    box(0, 0.98, 0, 0.44, 0.42, 0.25, look.shirt),
    ball(-0.21, 1.15, 0, 0.11, look.shirt),
    ball(0.21, 1.15, 0, 0.11, look.shirt),
    // Hals, Kopf, Gesicht
    cyl(0, 1.23, 0, 0.065, 0.08, skin),
    ball(0, 1.38, 0, 0.18, skin),
    ball(-0.17, 1.38, 0, 0.04, skin),
    ball(0.17, 1.38, 0, 0.04, skin),
    ball(-0.06, 1.41, 0.165, 0.022, 0x2c2420),
    ball(0.06, 1.41, 0.165, 0.022, 0x2c2420),
    ball(0, 1.36, 0.18, 0.03, 0xdcb48e),
    box(0, 1.3, 0.16, 0.07, 0.015, 0.02, 0xb0705a),
  ];
  if (!look.skipArms) {
    parts.push(
      cyl(-0.27, 0.93, 0, 0.065, 0.42, look.shirt),
      cyl(0.27, 0.93, 0, 0.065, 0.42, look.shirt),
      ball(-0.27, 0.69, 0.01, 0.065, skin),
      ball(0.27, 0.69, 0.01, 0.065, skin),
    );
  }
  if (!look.hat) {
    parts.push(ball(0, 1.46, -0.02, 0.18, hair, 0.12));
  } else if (look.hat.kind === "cap") {
    parts.push(ball(-0.12, 1.36, -0.08, 0.06, hair), ball(0.12, 1.36, -0.08, 0.06, hair));
    parts.push(ball(0, 1.47, -0.01, 0.19, look.hat.color, 0.12), box(0, 1.47, 0.17, 0.24, 0.025, 0.14, look.hat.color));
  } else if (look.hat.kind === "tophat") {
    parts.push(ball(-0.13, 1.37, -0.07, 0.065, hair), ball(0.13, 1.37, -0.07, 0.065, hair), ball(0, 1.4, -0.14, 0.08, hair));
    parts.push(
      cyl(0, 1.52, 0, 0.28, 0.032, look.hat.color),
      cyl(0, 1.57, 0, 0.195, 0.07, look.hat.band ?? 0xe2b15a),
      cyl(0, 1.74, 0, 0.185, 0.28, look.hat.color),
      cyl(0, 1.88, 0, 0.195, 0.025, look.hat.color),
    );
  } else if (look.hat.kind === "ranger") {
    // Markanter breitkrempiger Park-Ranger- / Safari-Hut mit dunklem Lederband & Goldabzeichen
    parts.push(ball(-0.12, 1.36, -0.08, 0.06, hair), ball(0.12, 1.36, -0.08, 0.06, hair), ball(0, 1.38, -0.14, 0.075, hair));
    parts.push(
      cyl(0, 1.5, 0, 0.36, 0.035, look.hat.color),
      cyl(0, 1.545, 0, 0.205, 0.055, look.hat.band ?? 0x3b2a1c),
      cyl(0, 1.64, 0, 0.185, 0.16, look.hat.color),
      box(0, 1.71, 0, 0.16, 0.04, 0.26, look.hat.color),
      box(0, 1.56, 0.205, 0.065, 0.065, 0.02, 0xf2c848),
    );
  } else {
    parts.push(ball(-0.12, 1.36, -0.08, 0.06, hair), ball(0.12, 1.36, -0.08, 0.06, hair));
    parts.push(ball(0, 1.49, 0, 0.21, look.hat.color, 0.15), cyl(0, 1.46, 0.01, 0.25, 0.03, look.hat.color), box(0, 1.6, 0, 0.04, 0.05, 0.3, look.hat.color));
  }
  if (look.extra) parts.push(...look.extra);
  return parts;
}

export type RangerPose = "idle" | "walkL" | "walkR" | "tend";

/**
 * 0.165: Unverwechselbarer Gehege-Ranger — Khaki-Uniformhemd mit Brusttaschen & Gold-Stern,
 * olivgrüne Arbeitshose & Wanderstiefel, breitkrempiger Safari-Hut, Rucksack mit Schlafrolle,
 * Futtereimer in der rechten Hand und Klemmbrett in der linken Hand.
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

  const stride = pose === "walkL" ? 1 : pose === "walkR" ? -1 : 0;
  const legSwing = stride * 0.32;
  const footZ = stride * 0.13;
  const tend = pose === "tend";

  const parts: Part[] = [
    // Robuste braune Wanderstiefel + bewegte Hosenbeine
    box(-0.12, 0.055, 0.04 + footZ, 0.18, 0.11, 0.32, boots),
    box(0.12, 0.055, 0.04 - footZ, 0.18, 0.11, 0.32, boots),
    cyl(-0.12, 0.36, footZ * 0.45, 0.098, 0.56, olive, { rx: legSwing }),
    cyl(0.12, 0.36, -footZ * 0.45, 0.098, 0.56, olive, { rx: -legSwing }),
    box(0, 0.66, 0, 0.43, 0.17, 0.25, olive),
    // Werkzeuggürtel mit Messingschnalle & Hüfttasche
    box(0, 0.75, 0, 0.46, 0.07, 0.28, belt),
    box(0, 0.75, 0.145, 0.09, 0.055, 0.025, 0xf2c848),
    box(-0.24, 0.72, 0.02, 0.09, 0.13, 0.12, 0x5c3e26),
    // Khaki-Ranger-Hemd mit olivgrüner Einsatzweste, Kragen, Schulterklappen & Gold-Abzeichen
    box(0, 0.99, 0, 0.45, 0.44, 0.26, shirt),
    box(-0.16, 0.98, 0.02, 0.16, 0.4, 0.27, vest),
    box(0.16, 0.98, 0.02, 0.16, 0.4, 0.27, vest),
    box(0, 0.98, -0.02, 0.44, 0.4, 0.22, vest),
    box(-0.13, 1.05, 0.16, 0.1, 0.09, 0.02, 0x3b5332),
    box(0.13, 1.05, 0.16, 0.1, 0.09, 0.02, 0x3b5332),
    // Leuchtendes goldenes Ranger-Brustabzeichen
    ball(0.13, 1.12, 0.165, 0.042, 0xf4cc44),
    // Kragen & Schultern
    cyl(0, 1.2, 0, 0.13, 0.06, olive),
    ball(-0.22, 1.16, 0, 0.11, shirt),
    ball(0.22, 1.16, 0, 0.11, shirt),
    // Feld-Rucksack mit aufgeschnallter Khaki-Rolle auf dem Rücken
    box(0, 0.98, -0.22, 0.34, 0.38, 0.18, 0x526b3c),
    box(0, 0.88, -0.31, 0.26, 0.16, 0.06, 0x3d522c),
    cyl(0, 1.21, -0.22, 0.068, 0.38, 0xd8c494, { rz: Math.PI / 2 }),
    // Hals, Kopf, Gesicht
    cyl(0, 1.24, 0, 0.065, 0.08, skin),
    ball(0, 1.39, 0, 0.18, skin),
    ball(-0.17, 1.39, 0, 0.04, skin),
    ball(0.17, 1.39, 0, 0.04, skin),
    ball(-0.06, 1.42, 0.165, 0.022, 0x2c2420),
    ball(0.06, 1.42, 0.165, 0.022, 0x2c2420),
    ball(0, 1.37, 0.18, 0.03, 0xdcb48e),
    box(0, 1.31, 0.16, 0.07, 0.015, 0.02, 0xb0705a),
    // Markanter breitkrempiger Park-Ranger-Hut
    ball(-0.12, 1.37, -0.08, 0.06, hair),
    ball(0.12, 1.37, -0.08, 0.06, hair),
    ball(0, 1.39, -0.14, 0.075, hair),
    cyl(0, 1.51, 0, 0.38, 0.036, hatColor),
    cyl(0, 1.555, 0, 0.21, 0.055, 0x3b2a1c),
    cyl(0, 1.65, 0, 0.19, 0.17, hatColor),
    box(0, 1.72, 0, 0.16, 0.04, 0.27, hatColor),
    box(0, 1.57, 0.21, 0.07, 0.07, 0.022, 0xf4cc44),
  ];

  // Arme + Ausrüstung: rechts Futtereimer (beim Füttern vorgestreckt), links Klemmbrett
  const rArmRx = tend ? -0.95 : -legSwing * 0.7;
  const lArmRx = tend ? -0.55 : legSwing * 0.7;
  parts.push(
    cyl(0.28, 0.94, tend ? 0.12 : 0, 0.066, 0.42, shirt, { rx: rArmRx }),
    cyl(-0.28, 0.94, tend ? 0.08 : 0, 0.066, 0.42, shirt, { rx: lArmRx }),
    ball(0.28, tend ? 0.8 : 0.7, tend ? 0.28 : -footZ * 0.4, 0.065, skin),
    ball(-0.28, tend ? 0.8 : 0.7, tend ? 0.2 : footZ * 0.4, 0.065, skin),
    // Futtereimer (verzinkt + goldgelbes Futter) in der rechten Hand
    cyl(0.32, tend ? 0.68 : 0.56, tend ? 0.34 : -footZ * 0.4 + 0.04, 0.12, 0.24, 0x9aa6b2, { rx: tend ? 0.55 : 0 }),
    cyl(0.32, tend ? 0.76 : 0.66, tend ? 0.39 : -footZ * 0.4 + 0.04, 0.105, 0.06, 0xe8c454, { rx: tend ? 0.55 : 0 }),
    // Feld-Klemmbrett mit Checkliste in der linken Hand
    box(-0.3, tend ? 0.84 : 0.72, tend ? 0.26 : footZ * 0.4 + 0.1, 0.04, 0.22, 0.18, 0x8a5a32, { rx: -0.45, ry: 0.25 }),
    box(-0.285, tend ? 0.85 : 0.73, tend ? 0.27 : footZ * 0.4 + 0.11, 0.015, 0.18, 0.14, 0xf6f0dc, { rx: -0.45, ry: 0.25 }),
  );
  return parts;
}
