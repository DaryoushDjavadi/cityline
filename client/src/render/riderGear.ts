/**
 * Ausrüstung für die Spielfigur und Mitfahrer: Schwimmweste, Skibrille, Motocross- und Schutzhelm, Bindungen.
 * Alles folgt der Kopf- und Körperform aus `figureShapes.ts`; Helme und Brillen gehören in die Kopfgruppe.
 */
import * as THREE from "three";
import { FORE_CLOTH, SHIN_CLOTH, THIGH_CLOTH, TORSO } from "./figureBuilder.ts";
import { Sculptor, headPatch, headShell, onHead, pillow, ramp, sheet, strand } from "./figureShapes.ts";

const CREAM = 0xf7ecd2;
const DARK = 0x26222a;

/** Schwimmweste für die Spielfigur: gepolsterte Schale um den Oberkörper mit Gurten und Schnallen. */
export function buildLifeVest(color: number, trim: number): THREE.Group {
  const group = new THREE.Group();
  const vest = new Sculptor(group);
  const open = (y: number): number => 0.05 + 0.5 * ramp(1.0, 1.1, y);
  vest.add(TORSO.patch(0.7, 1.12, open, (y) => Math.PI * 2 - open(y), 0.045, 0.03, 32, 12), color);
  for (const y of [0.755, 0.865, 0.965]) {
    vest.add(TORSO.patch(y, y + 0.034, 0, Math.PI * 2, 0.0485, 0.004, 32, 1), trim);
    vest.add(pillow(0.062, 0.05, 0.022, 0.6, 10), 0x26222a, { at: TORSO.point(y + 0.017, 0, 0.056) });
  }
  for (const side of [-1, 1]) vest.add(TORSO.patch(1.0, 1.09, side === 1 ? 0.7 : -1.1, side === 1 ? 1.1 : -0.7, 0.0485, 0.004, 4, 2), trim);
  vest.close();
  return group;
}

/** Skibrille mit gebogener Scheibe, Rahmen und Band rund um den Kopf (auch über der Mütze). */
export function buildGoggles(lens: number, strap: number): THREE.Group {
  const group = new THREE.Group();
  const g = new Sculptor(group);
  const nose = (a: number): number => 9 * ramp(26, 0, Math.abs(a));
  const side = (a: number, wide: number): number => 7 * ramp(wide * 0.55, wide, Math.abs(a));
  g.add(headPatch(-60, 60, (a) => 17 - side(a, 60), (a) => -15 + nose(a) + side(a, 60), (u, v) => 0.027 + 0.008 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI), 22, 6), CREAM);
  g.add(headPatch(-52, 52, (a) => 12.5 - side(a, 52), (a) => -10.5 + nose(a) + side(a, 52), (u, v) => 0.036 + 0.01 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI), 22, 6), lens, { finish: "gloss" });
  g.add(strand([onHead(-34, 5, 0.047), onHead(-22, 7, 0.05)], [0.006, 0.004], { seg: 5, flat: 0.4 }), 0xffffff, { finish: "gloss" });
  g.add(headPatch(56, 304, () => 8, () => -5, () => 0.05, 28, 1), strap);
  g.close();
  return group;
}

/** Motocross-Helm: runde Schale, Kinnbügel mit Lüftung, Schirm und Brille. */
export function buildMxHelmet(color: number): THREE.Group {
  const group = new THREE.Group();
  const h = new Sculptor(group);
  const dark = new THREE.Color(color).lerp(new THREE.Color(0x2a1626), 0.42).getHex();
  // Öffnung nur vorn am Gesicht, sonst bis zum Nacken
  const rim = (a: number): number => 66 + 72 * ramp(48, 76, Math.abs(a));
  h.add(headShell(rim, () => 0.056, { cols: 40, rows: 12 }), color);
  h.add(headPatch(-13, 13, () => 154, () => 25, () => 0.063, 6, 16), CREAM);
  for (const side of [-1, 1]) h.add(headPatch(side === 1 ? 84 : -146, side === 1 ? 146 : -84, (a) => 34 - Math.abs(Math.abs(a) - 115) * 0.4, (a) => 2 + Math.abs(Math.abs(a) - 100) * 0.35, () => 0.0615, 10, 4), CREAM);
  // Kinnbügel steht nach vorn heraus
  h.add(sheet(24, 5, (u, v, lift) => {
    const a = -80 + 160 * u;
    const front = Math.cos((a * Math.PI) / 180) ** 2;
    const p = onHead(a, -46 + 32 * v, lift ? 0.058 : 0.03);
    p.z += front * (0.1 - 0.035 * v);
    p.y -= front * 0.018;
    return p;
  }), color);
  for (const x of [-0.045, 0, 0.045]) h.add(pillow(0.026, 0.05, 0.02, 0.6, 8), DARK, { at: [x, -0.142, 0.333 - Math.abs(x) * 0.35] });
  // Schirm
  for (const under of [false, true]) {
    h.add(sheet(14, 4, (u, v) => {
      const a = -56 + 112 * u;
      const p = onHead(a, 33, 0.06);
      const reach = (under ? v : 1 - v) * 0.2 * Math.cos((a * Math.PI) / 180) ** 0.7;
      p.z += reach;
      p.y += 0.02 + reach * 0.12 - (under ? 0.014 : 0);
      return p;
    }, false), under ? DARK : dark);
  }
  h.add(headPatch(-62, 62, () => 19, () => -16, () => 0.045, 20, 5), DARK);
  h.add(headPatch(-52, 52, (a) => 14 - 5 * ramp(30, 52, Math.abs(a)), (a) => -11 + 6 * ramp(20, 0, Math.abs(a)), (u, v) => 0.052 + 0.014 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI), 20, 5), 0x37a9c9, { finish: "gloss" });
  h.close();
  return group;
}

/** Bauhelm mit Krempe und Rippe. */
export function buildHardHat(color: number): THREE.Group {
  const group = new THREE.Group();
  const h = new Sculptor(group);
  h.add(headShell(() => 64, (_, t) => 0.05 + 0.006 * Math.sin(t * Math.PI), { cols: 30, rows: 8 }), color);
  h.add(strand([48, 70, 90, 110, 132].map((e) => onHead(0, e, 0.055)), [0.014, 0.022, 0.014], { seg: 8, rows: 12 }), new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.3).getHex());
  for (const under of [false, true]) {
    h.add(sheet(30, 1, (u, v) => {
      const a = u * 360 - 180;
      const p = onHead(a, 26, 0.045);
      const k = ((under ? v : 1 - v) * (0.045 + 0.045 * ramp(80, 20, Math.abs(a)))) / Math.hypot(p.x, p.z);
      return p.set(p.x * (1 + k), p.y - k * 0.03 - (under ? 0.012 : 0), p.z * (1 + k));
    }, false), color);
  }
  h.close();
  return group;
}

/** Gepolsterte Bindung quer zum Brett: Sohle, Schaft hinten, zwei Riemen mit Schnallen. Fuß zeigt nach +x. */
export function buildBinding(accent: number, boot: boolean): THREE.Group {
  const group = new THREE.Group();
  const b = new Sculptor(group);
  b.add(pillow(0.34, 0.035, 0.17, 0.35, 16), DARK, { at: [0.01, 0.018, 0] });
  if (boot) b.add(pillow(0.32, 0.1, 0.15, 0.45, 18), 0x3a343d, { at: [0.02, 0.06, 0] });
  b.add(pillow(0.05, 0.19, 0.17, 0.5, 14), accent, { at: [-0.135, 0.1, 0], turn: [0, 0, 0.12] });
  for (const [x, high] of [[-0.035, 0.155], [0.085, 0.118]] as const) {
    b.add(strand([[x, 0.03, -0.088], [x, high * 0.8, -0.078], [x, high, 0], [x, high * 0.8, 0.078], [x, 0.03, 0.088]], [0.021, 0.024, 0.021], { flat: 0.4, seg: 8, rows: 12 }), accent);
    b.add(pillow(0.05, 0.03, 0.02, 0.6, 8), CREAM, { at: [x, high * 0.72, 0.088], turn: [-0.5, 0, 0] });
  }
  b.close();
  return group;
}

/** Skatehelm: glatte runde Schale tief im Nacken, Lüftungslöcher, umlaufende Kante, Kinnriemen. */
export function buildSkateHelmet(color: number, stripe: number): THREE.Group {
  const group = new THREE.Group();
  const h = new Sculptor(group);
  const dark = new THREE.Color(color).lerp(new THREE.Color(0x2a1626), 0.5).getHex();
  // Vorn über den Brauen, hinter den Ohren bis in den Nacken
  const rim = (a: number): number => 62 + 14 * ramp(35, 70, Math.abs(a)) + 26 * ramp(95, 130, Math.abs(a));
  h.add(headShell(rim, (_, t) => 0.05 + 0.012 * Math.sin(t * Math.PI), { cols: 44, rows: 14 }), color);
  h.add(headShell((a) => rim(a) + 2.4, (_, t) => (t > 0.9 ? 0.0545 : 0.03), { cols: 44, rows: 14 }), dark);
  // Streifen von der Stirn bis in den Nacken
  for (const [at, wide] of [[0, 9], [-15, 2.4], [15, 2.4]] as const) h.add(headPatch(at - wide, at + wide, () => 150, () => 31, () => 0.071, 4, 18), stripe);
  for (const a of [-52, -28, 28, 52]) h.add(pillow(0.034, 0.02, 0.014, 0.8, 10), DARK, { at: onHead(a, 58, 0.061), turn: [-0.95, (a * Math.PI) / 180, 0] });
  for (const a of [-128, -152, 152, 128]) h.add(pillow(0.034, 0.02, 0.014, 0.8, 10), DARK, { at: onHead(a, 44, 0.061), turn: [0.75, (a * Math.PI) / 180, 0] });
  for (const side of [-1, 1]) {
    h.add(strand([onHead(side * 74, 12, 0.03), onHead(side * 72, -14, 0.022), onHead(side * 52, -42, 0.012), onHead(side * 14, -58, 0.014)], [0.012, 0.012, 0.011, 0.011], { flat: 0.35, seg: 6 }), DARK);
    h.add(strand([onHead(side * 112, 6, 0.03), onHead(side * 90, -20, 0.022), onHead(side * 66, -32, 0.018)], [0.011, 0.011, 0.01], { flat: 0.35, seg: 6 }), DARK);
  }
  h.add(pillow(0.05, 0.026, 0.024, 0.6, 8), CREAM, { at: onHead(0, -59, 0.016), turn: [0.9, 0, 0] });
  h.close();
  return group;
}

/** Knie-, Ellbogen- und Handgelenkschoner an die Gelenke der Figur; Schalen bleiben beim Beugen vorn. */
export function addSkatePads(rig: THREE.Group, color: number): void {
  const PI = Math.PI;
  for (const key of ["left", "right"] as const) {
    const knee = new Sculptor(rig.userData[key + "Knee"] as THREE.Group);
    knee.add(SHIN_CLOTH.band(-0.085, -0.004, 0.013, 20, 4), DARK);
    knee.add(SHIN_CLOTH.band(-0.078, -0.062, 0.018, 20, 1), CREAM);
    knee.add(pillow(0.112, 0.125, 0.07, 0.72, 18), DARK, { at: [0, -0.012, 0.047] });
    knee.add(pillow(0.09, 0.1, 0.05, 0.8, 18), color, { at: [0, -0.008, 0.073] });
    for (const y of [-0.03, 0.014]) knee.add(pillow(0.06, 0.009, 0.012, 0.8, 8), DARK, { at: [0, y, 0.096] });
    knee.close();
    const thigh = new Sculptor(rig.userData[key + "Leg"] as THREE.Group);
    thigh.add(THIGH_CLOTH.band(-0.225, -0.17, 0.012, 20, 3), DARK);
    thigh.add(THIGH_CLOTH.band(-0.196, -0.18, 0.017, 20, 1), CREAM);
    thigh.close();
    const arm = new Sculptor(rig.userData[key + "Elbow"] as THREE.Group);
    arm.add(FORE_CLOTH.band(-0.075, -0.006, 0.011, 18, 3), DARK);
    arm.add(FORE_CLOTH.band(-0.068, -0.054, 0.015, 18, 1), CREAM);
    arm.add(pillow(0.08, 0.1, 0.05, 0.75, 16), color, { at: [0, -0.012, -0.046] });
    // Handgelenk: Manschette mit Schiene auf der Innenseite
    arm.add(FORE_CLOTH.band(-0.2, -0.135, 0.012, 18, 3), DARK);
    arm.add(FORE_CLOTH.patch(-0.196, -0.14, PI - 0.6, PI + 0.6, 0.018, 0.01, 6, 3), color);
    arm.close();
  }
}
