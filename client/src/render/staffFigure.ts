/**
 * 0.143: Park-Personal als richtige kleine Figuren statt Klötzchen — Schuhe, Hosenbeine, Gürtel, Oberkörper
 * mit Schultern, Arme mit Händen, Hals, Gesicht mit Augen und Nase, Ohren und Rollen-Kopfbedeckung.
 * Alles in einer Geometrie (ein Draw-Call pro Figur), gleiche Höhe wie die alten Figuren (~1,6).
 */
import { ballPart as ball, box, cylPart as cyl, type Part } from "./models.ts";

export interface StaffLook {
  trousers: number;
  shirt: number;
  shoes?: number;
  skin?: number;
  hair?: number;
  belt?: number;
  /** Kopfbedeckung: Schirmmütze, Schutzhelm oder keine. */
  hat?: { kind: "cap" | "helmet"; color: number } | null;
  /** Extra Uniform-Teile (Weste, Streifen, Namensschild …). */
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
    // Arme, Hände
    cyl(-0.27, 0.93, 0, 0.065, 0.42, look.shirt),
    cyl(0.27, 0.93, 0, 0.065, 0.42, look.shirt),
    ball(-0.27, 0.69, 0.01, 0.065, skin),
    ball(0.27, 0.69, 0.01, 0.065, skin),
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
  if (!look.hat) parts.push(ball(0, 1.46, -0.02, 0.18, hair, 0.12));
  else if (look.hat.kind === "cap") {
    parts.push(ball(-0.12, 1.36, -0.08, 0.06, hair), ball(0.12, 1.36, -0.08, 0.06, hair));
    parts.push(ball(0, 1.47, -0.01, 0.19, look.hat.color, 0.12), box(0, 1.47, 0.17, 0.24, 0.025, 0.14, look.hat.color));
  } else {
    parts.push(ball(-0.12, 1.36, -0.08, 0.06, hair), ball(0.12, 1.36, -0.08, 0.06, hair));
    parts.push(ball(0, 1.49, 0, 0.21, look.hat.color, 0.15), cyl(0, 1.46, 0.01, 0.25, 0.03, look.hat.color), box(0, 1.6, 0, 0.04, 0.05, 0.3, look.hat.color));
  }
  if (look.extra) parts.push(...look.extra);
  return parts;
}
