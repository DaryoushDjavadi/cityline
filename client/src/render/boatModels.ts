/** Boote der Stadt: Frachter, Kutter, Ausflugsschiff, Segelyacht und das Forschungsboot. +Z ist der Bug. */
import * as THREE from "three";
import { HUE, spread, Yard, type P3 } from "./shipyard.ts";

export type BoatKind = "cargo" | "fish" | "ferry" | "sail";

/** Kleines Steuerhaus: Sockel, umlaufende schräge Scheiben mit weißen Pfosten, Dach mit Überstand. */
function wheelhouse(y: Yard, at: P3, w: number, d: number, sill: number, glass: number, wall: number, roof: number, slant = 0.12): number {
  const [x, y0, z] = at;
  const [back, front] = [z - d / 2, z + d / 2];
  y.block([x, y0, z], [w, sill, d], wall, 0.04);
  const base = y0 + sill;
  const top = base + glass;
  const wide = (h: number): number => (w / 2) * (1 - 0.06 * ((h - base) / glass)) - 0.015;
  y.prism([[back + 0.02, base], [front - 0.02, base], [front - 0.02 + slant * 0.6, top], [back + 0.02, top]], wide, HUE.glass, x, true);
  for (const side of [-1, 1]) {
    for (const [k, zz] of [[0, front], [1, back + 0.03], [2, z]] as const) {
      const lean = k === 0 ? slant * 0.6 : 0;
      y.bar([x + side * (w / 2 - 0.01), base, zz - 0.02], [x + side * ((w / 2) * 0.94 - 0.01), top, zz - 0.02 + lean], 0.03, HUE.white);
    }
  }
  y.bar([x, base, front], [x, top, front + slant * 0.6], 0.022, HUE.white);
  y.block([x, top, z + slant * 0.4], [w + 0.14, 0.09, d + 0.2], roof, 0.04);
  return top + 0.09;
}

/** Container mit Rippen und Türstangen. */
function container(y: Yard, x: number, y0: number, z: number, w: number, h: number, l: number, color: number): void {
  const dark = new THREE.Color(color).multiplyScalar(0.8).getHex();
  y.box([x, y0 + h / 2, z], [w - 0.06, h - 0.05, l - 0.06], color);
  for (const side of [-1, 1]) {
    for (const zz of spread(z - l / 2 + 0.14, z + l / 2 - 0.14, 6)) y.box([x + side * (w / 2 - 0.02), y0 + h / 2, zz], [0.03, h - 0.12, 0.09], dark);
    for (const zz of [z - l / 2, z + l / 2]) y.bar([x + side * (w / 2 - 0.03), y0, zz], [x + side * (w / 2 - 0.03), y0 + h, zz], 0.035, dark);
    y.box([x, y0 + h - 0.02, z + side * (l / 2 - 0.02)], [w, 0.05, 0.05], dark);
  }
  for (const k of [-0.24, -0.08, 0.08, 0.24]) y.bar([x + k * w, y0 + 0.05, z + l / 2], [x + k * w, y0 + h - 0.07, z + l / 2], 0.012, HUE.cream);
}

function flag(y: Yard, at: P3, size: number, colors: readonly number[]): void {
  colors.forEach((color, i) => y.box([at[0], at[1] - i * size * 0.2, at[2] - size * 0.36], [0.015, size * 0.2, size * 0.7], color));
}

/** Kutter: Ruderhaus achtern, Netzbaum, Fischkisten, Reifen an der Bordwand. */
function fishing(): THREE.BufferGeometry {
  const y = new Yard();
  const hull = y.hull({
    stern: -1.1, bow: 1.4, beam: 0.98, keel: -0.24, bands: [[0.08, HUE.brickDark], [0.13, HUE.cream]], side: HUE.teal, edge: 0.46, rise: 0.3, riseStern: 0.1,
    transom: 0.72, shoulder: 0.5, full: 2, rake: 0.4, rail: HUE.cream, deck: 0.36, planks: [HUE.wood, HUE.woodDark], plankCount: 6,
  });
  const roof = wheelhouse(y, [0, 0.36, -0.42], 0.58, 0.58, 0.32, 0.24, HUE.cream, HUE.brick);
  y.box([0, 0.5, -0.725], [0.2, 0.36, 0.03], HUE.woodDark).box([0.06, 0.5, -0.745], [0.03, 0.03, 0.02], HUE.yellow);
  y.box([0, 0.42, -0.42], [0.6, 0.06, 0.6], HUE.brick);
  y.cyl([0.15, roof + 0.13, -0.56], 0.055, 0.3, HUE.plum, undefined, 7).cyl([0.15, roof + 0.2, -0.56], 0.062, 0.07, HUE.yellow, undefined, 7);
  y.lifebuoy([-0.305, 0.58, -0.36], 0.085).lifebuoy([0.305, 0.58, -0.36], 0.085);
  y.box([-0.14, roof + 0.04, -0.3], [0.12, 0.07, 0.09], HUE.yellow).ball([0, roof + 0.05, -0.2], 0.045, 0xfff1bf);
  // Mast mit Ladebaum, Netz und Tauwerk
  y.bar([0, 0.36, 0.14], [0, 1.92, 0.1], 0.03, HUE.woodDark, 6).bar([0, 0.75, 0.14], [0, 1.45, 0.92], 0.022, HUE.woodDark, 6);
  y.bar([0, 1.88, 0.1], [0, 0.84, 1.32], 0.007, HUE.rope).bar([0, 1.88, 0.1], [0, 1.46, 0.92], 0.007, HUE.rope).bar([0, 1.45, 0.92], [0, 0.85, 0.72], 0.007, HUE.rope);
  for (const side of [-1, 1]) y.bar([0, 1.8, 0.1], hull.edgeAt(-0.75, side), 0.007, HUE.rope);
  for (let i = 0; i < 7; i += 1) y.box([0, 1.74 - i * 0.13, 0.1 + (i + 0.5) * 0.15], [0.012, 0.09, 0.09], [HUE.brick, HUE.yellow, HUE.white, HUE.teal][i % 4]!);
  flag(y, [0, 1.98, 0.1], 0.2, [HUE.brick, HUE.white]);
  y.ball([0.02, 0.44, 0.56], [0.2, 0.11, 0.2], HUE.leaf).ball([-0.12, 0.42, 0.7], [0.13, 0.08, 0.13], 0x487f3a);
  for (const [x, z] of [[0.13, 0.62], [-0.05, 0.42], [-0.15, 0.58], [0.05, 0.72]] as const) y.ball([x, 0.53, z], 0.035, HUE.orange);
  for (const [x, z, color] of [[0.24, 0.02, HUE.orange], [-0.27, 0.1, HUE.yellow], [0.24, 0.24, HUE.teal]] as const) {
    y.block([x, 0.36, z], [0.2, 0.13, 0.17], color, 0.02).box([x, 0.495, z], [0.15, 0.02, 0.12], HUE.steel);
    y.box([x - 0.03, 0.51, z], [0.03, 0.02, 0.11], 0x8fb6bd).box([x + 0.03, 0.512, z], [0.03, 0.02, 0.1], 0x8fb6bd);
  }
  y.cyl([0, 0.5, -0.92], 0.075, 0.42, HUE.plum, [0, 0, Math.PI / 2], 8).cyl([0, 0.5, -0.92], 0.1, 0.24, HUE.rope, [0, 0, Math.PI / 2], 8);
  for (const side of [-1, 1]) {
    for (const z of [-0.7, -0.1, 0.45]) {
      const p = hull.sideAt(z, side, 0.3, 0.035);
      y.tyre([p.x, p.y, p.z], 0.085);
    }
  }
  return y.done();
}

/** Segelyacht: Aufbau mit Bullaugen, gewölbtes Großsegel mit roten Bahnen, Fock, Pinne, Badeleiter. */
function sailing(): THREE.BufferGeometry {
  const y = new Yard();
  const hull = y.hull({
    stern: -1.12, bow: 1.72, beam: 0.88, keel: -0.24, bands: [[0.07, HUE.tealDark], [0.12, HUE.yellow]], side: HUE.white, edge: 0.38, rise: 0.16, riseStern: 0.05,
    transom: 0.62, shoulder: 0.42, full: 1.7, rake: 0.62, floor: 0.45, rail: HUE.woodDark, deck: 0.38, planks: [HUE.wood, 0xd6a066], plankCount: 7, wall: 0.03,
  });
  y.prism([[-0.2, 0.38], [0.86, 0.38], [0.62, 0.56], [-0.2, 0.62]], (h) => 0.26 - (h - 0.38) * 0.25, HUE.cream);
  y.prism([[-0.22, 0.6], [0.63, 0.545], [0.62, 0.58], [-0.22, 0.645]], () => 0.225, HUE.brick);
  for (const side of [-1, 1]) for (const z of [-0.02, 0.2, 0.42]) y.porthole(new THREE.Vector3(side * 0.243, 0.48, z), side, 0.055);
  y.box([0, 0.6, 0.66], [0.2, 0.03, 0.16], HUE.glass, [0.6, 0, 0], true);
  // Plicht mit Bänken und Pinne
  y.box([0, 0.4, -0.58], [0.3, 0.03, 0.62], HUE.woodDark);
  for (const side of [-1, 1]) y.block([side * 0.23, 0.38, -0.58], [0.14, 0.12, 0.62], HUE.white, 0.02, HUE.teal);
  y.bar([0, 0.44, -1.02], [0.05, 0.6, -0.6], 0.018, HUE.woodDark).box([0, 0.12, -1.16], [0.03, 0.6, 0.12], HUE.woodDark);
  // Mast, Baum, Wanten
  y.cyl([0, 1.76, 0.24], 0.026, 2.72, HUE.cream, undefined, 6, 0.016).bar([0, 0.86, 0.22], [0.12, 0.88, -0.98], 0.022, HUE.woodDark, 6);
  y.bar([-0.3, 2.1, 0.24], [0.3, 2.1, 0.24], 0.012, HUE.steel);
  for (const side of [-1, 1]) y.bar([0, 3.05, 0.24], [side * 0.3, 2.1, 0.24], 0.006, HUE.plum).bar([side * 0.3, 2.1, 0.24], hull.edgeAt(0.2, side), 0.006, HUE.plum);
  y.bar([0, 3.08, 0.24], [0, 0.42, -1.1], 0.006, HUE.plum);
  y.sail([0.01, 0.92, 0.2], [0.12, 0.94, -0.96], [0, 3.02, 0.22], 0.2, [HUE.white, HUE.white, HUE.brick, HUE.white, HUE.white, HUE.brick, HUE.white]);
  y.sail([0.0, 0.6, 1.62], [0.13, 0.72, 0.36], [0, 2.75, 0.3], 0.16, [HUE.yellow, HUE.cream, HUE.cream, HUE.cream, HUE.cream], 4);
  y.bar([0, 0.58, 1.68], [0, 2.8, 0.28], 0.006, HUE.plum);
  flag(y, [0, 3.22, 0.22], 0.2, [HUE.brick, HUE.yellow]);
  y.railing([-0.35, 0.2].flatMap((x) => (x < 0 ? [hull.edgeAt(1.05, -1), hull.edgeAt(1.4, -1), hull.edgeAt(1.66, -1)] : [])), 0.14, HUE.steel, 0.01, 1);
  y.railing([hull.edgeAt(1.05, 1), hull.edgeAt(1.4, 1), hull.edgeAt(1.66, 1)], 0.14, HUE.steel, 0.01, 1);
  y.lifebuoy([0, 0.54, -1.1], 0.075, [0, 0, 0]);
  return y.done();
}

/** Ausflugsschiff: verglaster Salon, Sonnendeck mit gestreiftem Dach und Bänken, Brücke, roter Schornstein. */
function ferry(): THREE.BufferGeometry {
  const y = new Yard();
  const hull = y.hull({
    stern: -1.78, bow: 2.2, beam: 1.42, keel: -0.26, bands: [[0.1, HUE.brickDark], [0.16, HUE.yellow], [0.3, HUE.white], [0.38, HUE.brick]], side: HUE.white, edge: 0.56, rise: 0.26, riseStern: 0.04,
    transom: 0.84, shoulder: 0.5, full: 2.3, rake: 0.45, rail: HUE.woodDark, deck: 0.52, planks: [HUE.wood, 0xd6a066],
  });
  const [back, front] = [-1.42, 0.98];
  const mid = (back + front) / 2;
  // Salon: Brüstung, Fensterband mit Pfosten, Vordach
  y.block([0, 0.52, mid], [1.08, 0.24, front - back], HUE.white, 0.05).box([0, 0.7, mid], [1.1, 0.05, front - back + 0.02], HUE.brick);
  y.box([0, 0.94, mid], [1.03, 0.36, front - back - 0.06], HUE.glass, undefined, true);
  for (const side of [-1, 1]) {
    for (const z of spread(back + 0.04, front - 0.04, 8)) y.box([side * 0.52, 0.94, z], [0.05, 0.38, 0.05], HUE.white);
    for (const z of [-1.0, -0.2, 0.6]) y.lifebuoy([side * 0.57, 0.62, z], 0.075);
    for (const z of [-1.3, -0.4, 0.5, 1.2]) { const p = hull.sideAt(z, side, 0.34, 0.04); y.tyre([p.x, p.y, p.z], 0.09); }
    for (const x of [0.18]) y.box([side * x, 0.94, front - 0.01], [0.04, 0.38, 0.05], HUE.white);
  }
  y.block([0, 1.12, mid + 0.03], [1.28, 0.09, front - back + 0.26], HUE.cream, 0.04);
  const roof = 1.21;
  // Brücke vorn auf dem Sonnendeck
  const top = wheelhouse(y, [0, roof, 0.56], 0.78, 0.58, 0.22, 0.26, HUE.white, HUE.brick);
  y.box([0, roof + 0.13, 0.86], [0.4, 0.07, 0.02], HUE.teal);
  y.bar([0, top, 0.42], [0, top + 0.62, 0.36], 0.022, HUE.white, 6).bar([-0.18, top + 0.4, 0.38], [0.18, top + 0.4, 0.38], 0.014, HUE.white).box([0, top + 0.24, 0.46], [0.34, 0.05, 0.06], HUE.plum);
  flag(y, [0, top + 0.6, 0.35], 0.24, [HUE.brick, HUE.white, HUE.teal]);
  y.cyl([0.22, top + 0.05, 0.72], 0.035, 0.12, HUE.yellow, [Math.PI / 2, 0, 0], 7, 0.055);
  // Reling, Sonnendach, Bänke
  const rim = (side: number): THREE.Vector3[] => spread(back + 0.02, 0.22, 6).map((z) => new THREE.Vector3(side * 0.6, roof, z));
  y.railing(rim(-1), 0.2, HUE.white, 0.014).railing(rim(1), 0.2, HUE.white, 0.014);
  y.railing([-0.6, 0, 0.6].map((x) => new THREE.Vector3(x, roof, back + 0.02)), 0.2, HUE.white, 0.014);
  const cloth = roof + 0.62;
  for (const x of [-0.52, 0.52]) for (const z of [-1.3, -0.52]) y.bar([x, roof, z], [x, cloth, z], 0.016, HUE.woodDark);
  for (let i = 0; i < 6; i += 1) {
    const [a, b] = [-0.6 + i * 0.2, -0.4 + i * 0.2];
    const h = (x: number): number => cloth + 0.1 * (1 - (x / 0.6) ** 2);
    const color = i % 2 ? HUE.white : HUE.teal;
    y.quad([a, h(a), -1.38], [a, h(a), -0.44], [b, h(b), -0.44], [b, h(b), -1.38], color).quad([b, h(b) - 0.01, -1.38], [b, h(b) - 0.01, -0.44], [a, h(a) - 0.01, -0.44], [a, h(a) - 0.01, -1.38], HUE.cream);
    for (const [z, flip] of [[-0.44, false], [-1.38, true]] as const) {
      const pts: P3[] = [[a, h(a), z], [a + 0.1, h(a) - 0.09, z], [b, h(b), z]];
      if (flip) pts.reverse();
      y.tri(pts[0]!, pts[1]!, pts[2]!, color).tri(pts[2]!, pts[1]!, pts[0]!, color);
    }
  }
  for (const z of [-1.16, -0.86, -0.56]) for (const side of [-1, 1]) y.box([side * 0.27, roof + 0.1, z], [0.36, 0.035, 0.12], HUE.wood).box([side * 0.27, roof + 0.19, z - 0.065], [0.36, 0.09, 0.025], HUE.wood).box([side * 0.27, roof + 0.05, z], [0.3, 0.1, 0.05], HUE.plum);
  y.cyl([0, roof + 0.3, -0.12], 0.13, 0.6, HUE.brick, [-0.08, 0, 0], 9, 0.11).cyl([0, roof + 0.5, -0.137], 0.12, 0.1, HUE.white, [-0.08, 0, 0], 9).cyl([0, roof + 0.6, -0.145], 0.122, 0.08, HUE.plum, [-0.08, 0, 0], 9);
  // Vordeck
  y.railing([-1, 1].flatMap((side) => (side < 0 ? spread(1.1, 2.02, 4).map((z) => hull.edgeAt(z, -1)) : spread(2.02, 1.1, 4).map((z) => hull.edgeAt(z, 1)))), 0.2, HUE.white, 0.013);
  y.cyl([0, 0.58, 1.5], 0.06, 0.12, HUE.plum, undefined, 7).geo(new THREE.TorusGeometry(0.11, 0.028, 5, 9), HUE.rope, [0.2, 0.55, 1.35], [Math.PI / 2, 0, 0]);
  return y.done();
}

/** Küstenfrachter: Brücke achtern, bunte Container, Bordkran, Rettungsboot, Anker. */
function cargo(): THREE.BufferGeometry {
  const y = new Yard();
  const hull = y.hull({
    stern: -3.1, bow: 3.62, beam: 2.08, keel: -0.3, bands: [[0.16, HUE.brickDark], [0.25, HUE.cream]], side: HUE.tealDark, edge: 0.92, rise: 0.5, riseStern: 0.12,
    transom: 0.82, shoulder: 0.42, full: 3, rake: 0.6, floor: 0.75, rail: HUE.cream, deck: 0.82, planks: [0xb0645a, 0xa65c53], plankCount: 6, stations: 13,
  });
  // Aufbau: zwei Decks, Brücke mit Nocken
  y.block([0, 0.82, -2.22], [1.66, 0.62, 1.28], HUE.white, 0.06).block([0, 1.44, -2.28], [1.44, 0.46, 1.06], HUE.white, 0.06);
  y.box([0, 1.43, -2.22], [1.76, 0.06, 1.38], HUE.brick).box([0, 1.9, -2.24], [1.6, 0.05, 1.2], HUE.brick);
  for (const side of [-1, 1]) {
    for (const z of [-2.62, -2.22, -1.82]) y.box([side * 0.835, 1.15, z], [0.02, 0.22, 0.24], HUE.white).box([side * 0.845, 1.15, z], [0.02, 0.16, 0.18], HUE.glass, undefined, true);
    for (const z of [-2.56, -2.1]) y.box([side * 0.727, 1.68, z], [0.02, 0.2, 0.28], HUE.glass, undefined, true);
    y.lifebuoy([side * 0.85, 0.98, -1.62], 0.1);
    y.railing(spread(-2.86, -1.62, 4).map((z) => new THREE.Vector3(side * 0.84, 1.46, z)), 0.2, HUE.white, 0.016);
    for (const z of [-2.4, -1.5]) y.porthole(hull.sideAt(z, side, 0.6, 0.012), side, 0.09);
    const anchor = hull.sideAt(2.5, side, 0.86, 0.03);
    const turn: P3 = [0, -side * 0.5, 0];
    y.box([anchor.x, anchor.y - 0.12, anchor.z], [0.06, 0.28, 0.06], HUE.plum, turn).box([anchor.x, anchor.y - 0.24, anchor.z], [0.07, 0.06, 0.26], HUE.plum, turn);
  }
  for (const x of [-0.5, 0, 0.5]) y.box([x, 1.14, -1.57], [0.26, 0.2, 0.02], HUE.glass, undefined, true);
  const top = wheelhouse(y, [0, 1.92, -2.14], 1.5, 0.76, 0.16, 0.32, HUE.white, HUE.plum, 0.16);
  y.box([0, 1.96, -2.0], [2.0, 0.05, 0.4], HUE.white);
  for (const side of [-1, 1]) y.box([side * 0.97, 2.08, -2.0], [0.04, 0.2, 0.4], HUE.white).box([side * 0.86, 2.08, -1.81], [0.24, 0.2, 0.03], HUE.white);
  y.bar([0, top, -2.0], [0, top + 0.86, -2.0], 0.035, HUE.white, 6).bar([-0.3, top + 0.5, -2.0], [0.3, top + 0.5, -2.0], 0.02, HUE.white).box([0, top + 0.3, -1.94], [0.62, 0.07, 0.09], HUE.plum).ball([0.42, top + 0.12, -2.1], 0.13, HUE.white);
  flag(y, [0, top + 0.84, -2.02], 0.34, [HUE.brick, HUE.white, HUE.teal]);
  y.block([0, 1.9, -2.72], [0.52, 0.86, 0.36], HUE.brick, 0.07).box([0, 2.46, -2.72], [0.54, 0.14, 0.38], HUE.white).block([0, 2.74, -2.72], [0.46, 0.1, 0.32], HUE.plum, 0.04);
  for (const x of [-0.12, 0.12]) y.cyl([x, 2.86, -2.76], 0.05, 0.14, HUE.plumDark, undefined, 6);
  // Rettungsboot am Heck
  y.ball([0.62, 1.66, -2.78], [0.17, 0.15, 0.36], HUE.orange).box([0.62, 1.62, -2.78], [0.36, 0.035, 0.7], HUE.white);
  // Ladung: Lukensüll und Container in Reihen, oben unregelmäßig
  y.block([0, 0.82, 0.62], [1.7, 0.12, 3.7], HUE.plum, 0.04);
  const stacks: [number, number, readonly number[]][] = [
    [-0.44, -0.62, [HUE.brick, HUE.yellow]], [0.44, -0.62, [HUE.teal, HUE.cream]],
    [-0.42, 1.8, [HUE.orange]], [0.42, 1.8, [HUE.leaf]],
    [-0.44, 0.76, [HUE.yellow]], [0.44, 0.76, [HUE.brick, HUE.teal]],
  ];
  for (const [x, z, colors] of stacks) colors.forEach((color, i) => container(y, x, 0.94 + i * 0.53, z + (z === 0.76 ? -0.14 : z > 1 ? -0.1 : 0), 0.8, 0.52, z === -0.62 ? 1.12 : 0.98, color));
  // Bordkran vor den Containern
  y.cyl([0, 1.24, 2.52], 0.15, 0.84, HUE.yellow, undefined, 8, 0.12).block([0, 1.6, 2.5], [0.36, 0.3, 0.44], HUE.yellow, 0.05).box([0.02, 1.78, 2.73], [0.24, 0.16, 0.02], HUE.glass, undefined, true);
  for (const x of [-0.1, 0.1]) y.bar([x, 1.88, 2.4], [x, 2.52, 0.74], 0.028, HUE.yellow);
  for (let i = 0; i < 5; i += 1) { const k = i / 5; y.bar([-0.1, 1.88 + 0.64 * k, 2.4 - 1.66 * k], [0.1, 1.88 + 0.64 * (k + 0.2), 2.4 - 1.66 * (k + 0.2)], 0.015, HUE.ochre); }
  y.bar([0, 1.98, 2.6], [0, 2.52, 0.76], 0.01, HUE.plum).bar([0, 2.52, 0.76], [0, 2.2, 0.76], 0.01, HUE.plum).box([0, 2.16, 0.76], [0.08, 0.12, 0.08], HUE.brick);
  // Back mit Winde und Pollern
  y.cyl([0, 0.95, 3.0], 0.09, 0.5, HUE.plum, [0, 0, Math.PI / 2], 8).cyl([0, 0.95, 3.0], 0.13, 0.2, HUE.rope, [0, 0, Math.PI / 2], 8);
  for (const side of [-1, 1]) y.railing(spread(2.3, 3.4, 4).map((z) => hull.edgeAt(z, side)), 0.2, HUE.cream, 0.018);
  y.bar([0, 1.4, 3.42], [0, 1.95, 3.42], 0.02, HUE.white).ball([0, 1.97, 3.42], 0.05, 0xfff1bf);
  return y.done();
}

export function buildBoatGeometry(kind: BoatKind): THREE.BufferGeometry {
  return { fish: fishing, sail: sailing, ferry, cargo }[kind]();
}

/** Forschungsboot. Mast, Flaggenrah, Lampen und Fensterschein in `seaLayer.ts` sitzen auf diesen Maßen. */
export function buildResearchBoatGeometry(): THREE.BufferGeometry {
  const y = new Yard();
  const hull = y.hull({
    stern: -2.85, bow: 3.18, beam: 2.24, keel: -0.42, bands: [[0.2, HUE.tealDark], [0.28, HUE.yellow]], side: HUE.white, edge: 0.7, rise: 0.42, riseStern: 0.05,
    transom: 0.88, shoulder: 0.45, full: 2.2, rake: 0.75, rail: HUE.brick, deck: 0.62, planks: [HUE.wood, 0xd6a066], plankCount: 10, stations: 13,
  });
  // Deckshaus und Brücke
  y.block([0, 0.62, 0.42], [1.5, 0.58, 1.88], HUE.white, 0.07).box([0, 0.78, 0.42], [1.53, 0.1, 1.91], HUE.brick);
  for (const side of [-1, 1]) for (const z of [0.0, 0.46, 0.92]) y.porthole(new THREE.Vector3(side * 0.755, 1.0, z), side, 0.1);
  y.block([0, 1.2, 0.48], [1.44, 0.12, 1.56], HUE.white, 0.04);
  const wide = (h: number): number => 0.71 - (h - 1.3) * 0.1;
  y.prism([[-0.24, 1.3], [1.22, 1.3], [1.38, 1.66], [-0.24, 1.66]], wide, HUE.glass, 0, true);
  for (const side of [-1, 1]) for (const [a, b] of [[-0.24, -0.24], [0.3, 0.3], [0.78, 0.84], [1.22, 1.38]] as const) y.bar([side * 0.71, 1.3, a], [side * 0.675, 1.66, b], 0.036, HUE.white);
  for (const x of [-0.24, 0.24]) y.bar([x, 1.3, 1.23], [x * 0.96, 1.66, 1.39], 0.028, HUE.white);
  y.block([0, 1.66, 0.54], [1.66, 0.12, 1.94], HUE.brick, 0.05);
  y.box([0, 0.92, -0.53], [0.46, 0.6, 0.03], HUE.woodDark).box([0, 1.06, -0.55], [0.24, 0.2, 0.02], HUE.glass, undefined, true);
  // Mast mit Rah, Radar, Scheinwerfer
  y.cyl([0, 2.56, 0.22], 0.056, 1.6, HUE.white, undefined, 7, 0.034).bar([-0.56, 2.86, 0.22], [0.56, 2.86, 0.22], 0.022, HUE.white, 5);
  for (const side of [-1, 1]) y.bar([0, 3.2, 0.22], [side * 0.66, 1.78, -0.3], 0.01, HUE.plum);
  y.cyl([0, 1.88, 0.92], 0.12, 0.2, HUE.steel, undefined, 7, 0.09).ball([0, 2.06, 0.92], [0.24, 0.19, 0.24], HUE.white).box([0, 2.26, 0.3], [0.7, 0.08, 0.1], HUE.plum);
  for (const side of [-1, 1]) y.cyl([side * 0.5, 1.88, 1.2], 0.09, 0.12, HUE.yellow, [Math.PI / 2, 0, 0], 8, 0.11).cyl([side * 0.5, 1.88, 1.265], 0.085, 0.02, 0xfff1bf, [Math.PI / 2, 0, 0], 8);
  // Reling, Rettungsringe, Fender
  const line = [-2.6, -1.8, -1.0, -0.1, 0.8, 1.6, 2.3, 2.9];
  for (const side of [-1, 1]) {
    y.railing(line.map((z) => hull.edgeAt(z, side)), 0.32, HUE.white, 0.02);
    y.lifebuoy([side * 0.79, 1.0, -0.32], 0.16);
    for (const z of [-1.9, -0.6, 0.8]) { const p = hull.sideAt(z, side, 0.42, 0.1); y.ball([p.x, p.y, p.z], [0.1, 0.17, 0.1], HUE.orange); }
  }
  y.bar(hull.edgeAt(2.9, -1).add(new THREE.Vector3(0, 0.32, 0)), hull.edgeAt(2.9, 1).add(new THREE.Vector3(0, 0.32, 0)), 0.024, HUE.white);
  // Heck: Kranbogen mit Seil und Tauchglocke, Winde, Kisten, Taucherflaschen
  for (const side of [-1, 1]) y.bar([side * 0.86, 0.62, -2.3], [side * 0.62, 1.86, -2.52], 0.06, HUE.yellow, 6).bar([side * 0.84, 0.62, -1.8], [side * 0.72, 1.3, -2.42], 0.035, HUE.ochre, 5);
  y.bar([-0.66, 1.86, -2.52], [0.66, 1.86, -2.52], 0.07, HUE.yellow, 6).cyl([0, 1.76, -2.52], 0.08, 0.06, HUE.plum, [0, 0, Math.PI / 2], 8).bar([0, 1.7, -2.5], [0, 1.3, -2.5], 0.012, HUE.plum);
  y.ball([0, 1.13, -2.5], 0.2, HUE.orange).cyl([0, 1.13, -2.31], 0.1, 0.03, HUE.glass, [Math.PI / 2, 0, 0], 8);
  y.cyl([0, 0.84, -1.52], 0.12, 0.82, HUE.plum, [0, 0, Math.PI / 2], 8).cyl([0, 0.84, -1.52], 0.2, 0.46, HUE.rope, [0, 0, Math.PI / 2], 9);
  for (const x of [-0.34, 0.34]) y.box([x, 0.76, -1.52], [0.06, 0.32, 0.3], HUE.plum);
  y.block([0.62, 0.62, -0.92], [0.5, 0.34, 0.44], HUE.yellow, 0.04).box([0.62, 0.84, -0.92], [0.52, 0.03, 0.46], HUE.ochre).box([0.62, 0.82, -1.15], [0.12, 0.06, 0.02], HUE.plum);
  for (const x of [-0.78, -0.6, -0.42]) y.cyl([x, 0.84, -0.78], 0.075, 0.42, x === -0.6 ? HUE.yellow : HUE.teal, undefined, 8).cyl([x, 1.08, -0.78], 0.03, 0.08, HUE.plum, undefined, 6);
  // Vorschiff: Winde, Poller, Tauwerk
  y.cyl([0, 0.74, 2.1], 0.11, 0.24, HUE.plum, undefined, 8).cyl([0, 0.87, 2.1], 0.15, 0.05, HUE.plum, undefined, 8).geo(new THREE.TorusGeometry(0.2, 0.05, 5, 10), HUE.rope, [0.42, 0.66, 1.72], [Math.PI / 2, 0, 0]).geo(new THREE.TorusGeometry(0.14, 0.045, 5, 9), HUE.rope, [0.42, 0.73, 1.72], [Math.PI / 2, 0, 0]);
  y.box([-0.36, 0.65, 1.8], [0.4, 0.06, 0.4], HUE.white).box([-0.36, 0.69, 1.8], [0.3, 0.03, 0.3], HUE.glass, undefined, true);
  return y.done();
}
