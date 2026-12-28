/** Skateboard, protective gear and stance of the person on it. */
import * as THREE from "three";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { Sculptor, pillow, sheet } from "./figureShapes.ts";
import { addSkatePads, buildSkateHelmet } from "./riderGear.ts";
import type { RiderRigOptions } from "./riderRig.ts";

export const SKATE_SCALE = 1.12;
const DECK_Y = 0.112;
export const SKATE_RIDER: RiderRigOptions = { front: -1, footY: DECK_Y + 0.013, stance: 0.24, scale: SKATE_SCALE };

const HALF = 0.465;
const WIDE = 0.124;
const METAL = 0xb9b7bf;
const DARK = 0x3b343c;
const MAPLE = 0xe3b777;

/** Surface of the deck: raised edges in the middle, nose and tail bent up. */
function deckPoint(u: number, v: number, off: number): THREE.Vector3 {
  const z = (v * 2 - 1) * HALF;
  const a = Math.abs(z);
  const tip = Math.max(0, (a - 0.345) / (HALF - 0.345));
  const half = WIDE * Math.sqrt(Math.max(0, 1 - tip ** 2.3 * 0.995));
  const side = u * 2 - 1;
  const bend = Math.max(0, a - 0.285);
  const kick = bend * bend * 2.1 + Math.max(0, a - 0.33) * 0.12;
  const concave = 0.013 * side * side * (1 - Math.min(1, tip * 1.4));
  return new THREE.Vector3(side * half, DECK_Y + kick + concave + off, z);
}

let art: THREE.CanvasTexture | null = null;
/** Print below the deck: a sun with rays over waves. */
function deckArt(): THREE.CanvasTexture | null {
  if (art || typeof document === "undefined") return art;
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 512;
  const g = cv.getContext("2d");
  if (!g) return null;
  g.fillStyle = "#f5b83a";
  g.fillRect(0, 0, 128, 512);
  g.fillStyle = "#f6ebd9";
  for (let k = 0; k < 14; k += 1) {
    const a = (k / 14) * Math.PI * 2;
    g.beginPath();
    g.moveTo(64, 256);
    g.lineTo(64 + Math.cos(a - 0.11) * 300, 256 + Math.sin(a - 0.11) * 300);
    g.lineTo(64 + Math.cos(a + 0.11) * 300, 256 + Math.sin(a + 0.11) * 300);
    g.fill();
  }
  g.fillStyle = "#d9482c";
  g.beginPath();
  g.arc(64, 256, 46, 0, Math.PI * 2);
  g.fill();
  for (const flip of [false, true]) {
    g.save();
    if (flip) {
      g.translate(128, 512);
      g.rotate(Math.PI);
    }
    for (const [y, color] of [[128, "#2f9c9c"], [98, "#f6ebd9"], [84, "#1f6f78"], [44, "#5b4c58"]] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, 0);
      for (let x = 0; x <= 128; x += 4) g.lineTo(x, y + Math.sin(x * 0.098 + y) * 11);
      g.lineTo(128, 0);
      g.fill();
    }
    g.restore();
  }
  art = new THREE.CanvasTexture(cv);
  art.colorSpace = THREE.SRGBColorSpace;
  art.anisotropy = 4;
  return art;
}

const lathe = (points: [number, number][], seg = 18): THREE.BufferGeometry => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg);

/** Board along +Z on four wheels, wheels touch y = 0. Black grip on top, the print is below, where a flip shows it. */
export function buildSkateboard(): THREE.Group {
  const group = new THREE.Group();
  const s = new Sculptor(group);
  const grip = sheet(10, 34, (u, v) => deckPoint(1 - u, v, 0.0105), false);
  s.add(grip, 0x2c262b);
  // Seven layers of maple, the middle one dyed
  const rim = (side: number, from: number, to: number): THREE.BufferGeometry => sheet(34, 1, (u, v) => deckPoint(side, side ? u : 1 - u, from + (to - from) * v), false);
  for (const [from, to, color] of [[-0.004, 0.001, MAPLE], [0.001, 0.0055, 0xd9482c], [0.0055, 0.0105, MAPLE]] as const) for (const side of [0, 1]) s.add(rim(side, from, to), color);
  for (const z of [-0.235, 0.235]) {
    const out = Math.sign(z);
    for (const x of [-0.021, 0.021]) for (const dz of [-0.033, 0.033]) s.add(new THREE.CylinderGeometry(0.0062, 0.0062, 0.003, 8), METAL, { at: [x, DECK_Y + 0.012, z + dz], finish: "gloss" });
    s.add(pillow(0.062, 0.016, 0.096, 0.35, 12), DARK, { at: [0, DECK_Y - 0.011, z] });
    // Truck: bushings, hanger and axle
    s.add(new THREE.CylinderGeometry(0.018, 0.02, 0.028, 12), 0xf5b83a, { at: [0, DECK_Y - 0.03, z - out * 0.008], turn: [out * 0.35, 0, 0] });
    s.add(pillow(0.05, 0.036, 0.04, 0.7, 12), METAL, { at: [0, 0.062, z], finish: "gloss" });
    s.add(pillow(0.15, 0.026, 0.028, 0.6, 12), METAL, { at: [0, 0.05, z], finish: "gloss" });
    s.add(new THREE.CylinderGeometry(0.006, 0.006, 0.25, 8), METAL, { at: [0, 0.045, z], turn: [0, 0, Math.PI / 2], finish: "gloss" });
    for (const x of [-0.098, 0.098]) {
      s.add(lathe([[0.017, -0.026], [0.034, -0.026], [0.042, -0.019], [0.045, -0.01], [0.045, 0.01], [0.042, 0.019], [0.034, 0.026], [0.017, 0.026]]), 0xf6ebd9, { at: [x, 0.045, z], turn: [0, 0, Math.PI / 2] });
      for (const e of [-1, 1]) {
        s.add(new THREE.CylinderGeometry(0.0175, 0.0175, 0.003, 14), 0xd9482c, { at: [x + e * 0.0235, 0.045, z], turn: [0, 0, Math.PI / 2] });
        s.add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.006, 6), METAL, { at: [x + e * 0.0255, 0.045, z], turn: [0, 0, Math.PI / 2], finish: "gloss" });
      }
    }
  }
  s.close();
  const below = sheet(10, 34, (u, v) => deckPoint(u, v, -0.004), false);
  const at = below.getAttribute("position");
  below.setAttribute("uv", new THREE.Float32BufferAttribute(Array.from({ length: at.count }, (_, i) => [at.getX(i) / (WIDE * 2) + 0.5, at.getZ(i) / (HALF * 2) + 0.5]).flat(), 2));
  const map = deckArt();
  const print = new THREE.Mesh(below, new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : 0xf5b83a, roughness: 0.4 }));
  print.userData.sheet = true;
  group.add(print);
  return group;
}

const GEAR = [
  { shell: 0xd9482c, stripe: 0xf6ebd9 },
  { shell: 0x2f9c9c, stripe: 0xf5b83a },
  { shell: 0xf5b83a, stripe: 0x5b4c58 },
  { shell: 0x5b4c58, stripe: 0xf5b83a },
  { shell: 0xf6ebd9, stripe: 0xd9482c },
] as const;

/** The figure in helmet and pads, turned sideways onto the board. */
export function buildSkater(config: AvatarConfig, detail?: number): THREE.Group {
  const eyes = config.accessory === "glasses" || config.accessory === "sunglasses";
  const rig = buildAvatarRig({
    ...config,
    accessory: eyes ? config.accessory : "none",
    // Whatever would stick out through the helmet lies flat below it
    hairStyle: config.hairStyle === "long" || config.hairStyle === "braid" ? config.hairStyle : "buzz",
    shirtStyle: config.shirtStyle === "dress" ? "tee" : config.shirtStyle,
    bottomStyle: config.bottomStyle === "skirt" || config.shirtStyle === "dress" ? "shorts" : config.bottomStyle,
    shoeStyle: config.shoeStyle === "sandals" ? "sneaker" : config.shoeStyle,
  }, { articulated: true, detail });
  const gear = GEAR[(config.shirtColor * 3 + config.hairColor) % GEAR.length]!;
  (rig.userData.head as THREE.Group).add(buildSkateHelmet(gear.shell, gear.stripe));
  addSkatePads(rig, gear.shell);
  rig.rotation.y = Math.PI / 2;
  return rig;
}
