/** Jetski with rider, frozen into one shape per look. +Z is the bow, y = 0 the water line. */
import * as THREE from "three";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { poseSitting } from "./riderRig.ts";
import { HUE, Yard } from "./shipyard.ts";
import { bakeFigure } from "./skiLiftModels.ts";
import { defaultAvatarForSeed } from "../ui/avatarConfig.ts";

/** Main and second colour, vest of the rider. */
const LOOKS = [
  { main: HUE.brick, second: HUE.yellow, vest: HUE.yellow, seed: "jet-1" },
  { main: HUE.teal, second: HUE.orange, vest: HUE.orange, seed: "jet-7" },
  { main: HUE.yellow, second: HUE.plum, vest: HUE.teal, seed: "jet-4" },
] as const;
export const JETSKI_LOOKS = LOOKS.length;

/** The craft without a rider. */
export function jetskiCraft(main: number, second: number): THREE.BufferGeometry {
  const y = new Yard();
  const hull = y.hull({
    stern: -1.2, bow: 1.34, beam: 0.98, keel: -0.24, bands: [[0.05, HUE.plumDark], [0.13, second], [0.2, HUE.white]], side: main, edge: 0.33, rise: 0.13, riseStern: 0.02,
    transom: 0.86, shoulder: 0.45, full: 2, rake: 0.42, floor: 0.5, rail: HUE.plumDark, deck: 0.31, planks: [HUE.plum, HUE.plum], plankCount: 4, wall: 0.05,
  });
  // Bonnet with a sharp nose, vents and a light strip
  const hood = [[-0.02, 0.33, 0.4, 0.81, 0.19], [0.5, 0.34, 0.37, 0.76, 0.14], [0.9, 0.39, 0.25, 0.61, 0.09], [1.17, 0.45, 0.06, 0.5, 0.02]] as const;
  for (let i = 0; i < hood.length - 1; i += 1) {
    const [z0, low0, wide0, top0, thin0] = hood[i]!;
    const [z1, low1, wide1, top1, thin1] = hood[i + 1]!;
    y.quad([thin0, top0, z0], [thin1, top1, z1], [wide1, low1, z1], [wide0, low0, z0], main);
    y.quad([-thin1, top1, z1], [-thin0, top0, z0], [-wide0, low0, z0], [-wide1, low1, z1], main);
    y.quad([-thin0, top0, z0], [-thin1, top1, z1], [thin1, top1, z1], [thin0, top0, z0], main);
  }
  y.quad([0.02, 0.5, 1.17], [-0.02, 0.5, 1.17], [-0.06, 0.45, 1.17], [0.06, 0.45, 1.17], main);
  y.quad([-0.4, 0.33, -0.02], [-0.19, 0.81, -0.02], [0.19, 0.81, -0.02], [0.4, 0.33, -0.02], main);
  y.quad([-0.07, 0.766, 0.5], [-0.05, 0.617, 0.9], [0.05, 0.617, 0.9], [0.07, 0.766, 0.5], HUE.white);
  y.prism([[0.26, 0.76], [0.56, 0.73], [0.36, 0.97], [0.28, 0.99]], (h) => 0.17 - (h - 0.73) * 0.12, HUE.glass);
  for (const side of [-1, 1]) {
    y.box([side * 0.27, 0.6, 0.42], [0.03, 0.05, 0.24], HUE.plumDark, [0.3, 0, side * 0.55]);
    y.box([side * 0.3, 0.5, 0.36], [0.03, 0.04, 0.3], HUE.plumDark, [0.25, 0, side * 0.55]);
    const p = hull.sideAt(0.1, side, 0.24, 0.015);
    y.box([p.x, p.y, p.z], [0.02, 0.06, 1.1], HUE.yellow);
    // Sponson and foot rest
    y.box([side * 0.45, 0.08, -0.75], [0.09, 0.09, 0.56], HUE.plumDark);
    y.box([side * 0.31, 0.33, -0.22], [0.2, 0.03, 0.9], HUE.stone);
  }
  // Two-step seat with coloured flanks
  y.prism([[-1.0, 0.32], [0.02, 0.32], [0.02, 0.72], [-0.44, 0.66], [-0.52, 0.72], [-1.0, 0.68]], (h) => 0.22 - (h - 0.32) * 0.18, main);
  y.prism([[-1.02, 0.66], [-0.52, 0.7], [-0.44, 0.645], [0.0, 0.7], [0.0, 0.77], [-0.42, 0.72], [-0.52, 0.79], [-0.98, 0.76]], () => 0.185, HUE.plumDark);
  y.box([0, 0.83, -0.96], [0.3, 0.04, 0.05], HUE.steel).box([-0.14, 0.77, -0.96], [0.04, 0.12, 0.05], HUE.steel).box([0.14, 0.77, -0.96], [0.04, 0.12, 0.05], HUE.steel);
  // Steering column, bar, grips and dial
  y.bar([0, 0.8, 0.26], [0, 1.0, 0.12], 0.05, HUE.plum, 6).bar([-0.3, 1.02, 0.07], [0.3, 1.02, 0.07], 0.022, HUE.steel, 6);
  for (const side of [-1, 1]) {
    y.bar([side * 0.2, 1.02, 0.07], [side * 0.36, 1.02, 0.05], 0.036, HUE.plumDark, 6);
    y.bar([side * 0.24, 0.9, 0.36], [side * 0.37, 0.98, 0.32], 0.02, HUE.plumDark).box([side * 0.4, 0.99, 0.31], [0.12, 0.08, 0.03], HUE.white);
  }
  y.box([0, 1.03, 0.13], [0.16, 0.05, 0.1], HUE.plumDark, [0.5, 0, 0]);
  // Jet
  y.cyl([0, 0.06, -1.24], 0.12, 0.14, HUE.steel, [Math.PI / 2, 0, 0], 8).box([0, 0.32, -1.24], [0.5, 0.05, 0.16], HUE.stone);
  return y.done();
}

const shapes: THREE.BufferGeometry[] = [];

/** Built once per look and shared; never dispose it. */
export function jetskiShape(look: number): THREE.BufferGeometry {
  shapes[look] ??= (() => {
    const { main, second, vest, seed } = LOOKS[look % LOOKS.length]!;
    const root = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({ vertexColors: true });
    const body = jetskiCraft(main, second);
    root.add(new THREE.Mesh(body, material));
    const rider = buildAvatarRig({ ...defaultAvatarForSeed(seed), bottomStyle: "shorts", shirtStyle: "tee", accessory: "sunglasses" }, { articulated: true, detail: 0.35 });
    poseSitting(rider, { foot: [0.3, 0.09, 0.2], hand: [0.31, 0.85, 0.34], bend: 0.42, kneesOut: 0.42 });
    rider.scale.setScalar(0.94);
    rider.position.set(0, 0.24, -0.3);
    const spine = (rider.userData as Record<string, THREE.Object3D>).spine;
    if (spine) {
      const coat = new THREE.MeshStandardMaterial({ color: vest });
      const trim = new THREE.MeshStandardMaterial({ color: HUE.white });
      const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.165, 0.33, 10).scale(1, 1, 0.8), coat);
      jacket.position.y = 0.2;
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 10).scale(1, 1, 0.8), trim);
      belt.position.y = 0.16;
      spine.add(jacket, belt);
    }
    root.add(rider);
    const shape = bakeFigure(root);
    disposeObject3D(root);
    return shape;
  })();
  return shapes[look]!;
}
