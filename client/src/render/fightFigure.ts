/** Raufbold im Park und die eigenen Arme: Spielfigur mit bandagierten Fäusten und drei Gesichtern (wütend, getroffen, k.o.). */
import * as THREE from "three";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { buildAvatarRig } from "./figureBuilder.ts";
import { Profile, Sculptor, headPatch, onHead, pillow, strand } from "./figureShapes.ts";

const TAPE = 0xf6ebd9;
const TAPE_SHADE = 0xdccbb0;
const SKINS = [0xf4d6b8, 0xecc39b, 0xdfb082, 0xc79161, 0x9d6840, 0x6f462c];
const HAIRS = [0x231d1a, 0x4a3122, 0x7c4728, 0xb8552a, 0xdfb563];
const mixed = (a: number, b: number, k: number): number => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();

type Spot = [number, number, number];

/** Geballte Faust im Handgelenk: Finger zeigen nach -y, Daumen nach +z, Handrücken nach `side`. */
function sculptFist(s: Sculptor, side: number, skin: number): void {
  const warm = mixed(skin, 0xcf5b43, 0.22);
  s.add(pillow(0.05, 0.078, 0.084, 0.62, 16), skin, { at: [side * 0.004, -0.04, 0] });
  for (let k = 0; k < 4; k += 1) {
    const z = 0.031 - k * 0.0205;
    const big = [0.0125, 0.0132, 0.0126, 0.0112][k]!;
    const low = [-0.071, -0.075, -0.072, -0.067][k]!;
    const path: Spot[] = [[side * 0.016, low + 0.012, z], [side * 0.012, low - 0.006, z], [-side * 0.016, low - 0.007, z], [-side * 0.032, low + 0.012, z], [-side * 0.026, low + 0.032, z]];
    s.add(strand(path, [big, big * 1.08, big, big, big * 0.85], { seg: 9, rows: 14 }), skin);
    s.add(pillow(0.012, 0.014, 0.014, 0.95, 8), warm, { at: [side * 0.0205, low + 0.003, z] });
  }
  const thumb: Spot[] = [[side * 0.002, -0.012, 0.032], [-side * 0.018, -0.032, 0.046], [-side * 0.037, -0.05, 0.034], [-side * 0.044, -0.06, 0.008]];
  s.add(strand(thumb, [0.0165, 0.0155, 0.0135, 0.0105], { seg: 10, rows: 14 }), skin);
  // Bandage: zwei Lagen über den Handrücken, drei ums Handgelenk
  s.add(pillow(0.058, 0.03, 0.09, 0.62, 18), TAPE, { at: [side * 0.004, -0.044, 0], turn: [side * 0.1, 0, 0] });
  s.add(pillow(0.057, 0.026, 0.087, 0.62, 18), TAPE_SHADE, { at: [side * 0.003, -0.024, 0], turn: [side * -0.12, 0, 0] });
  const wrist = new Profile([{ y: -0.012, rx: 0.029, rz: 0.036, e: 2.3 }, { y: 0.02, rx: 0.031, rz: 0.035 }, { y: 0.052, rx: 0.034, rz: 0.037 }]);
  for (let k = 0; k < 3; k += 1) s.add(wrist.skin({ from: -0.012 + k * 0.021, to: 0.012 + k * 0.021, seg: 16, rows: 3, off: k % 2 ? 0.0015 : 0.003, round: 0.2 }), k % 2 ? TAPE_SHADE : TAPE);
}

function sculptMoods(head: THREE.Object3D, skin: number, hair: number): [THREE.Group, THREE.Group, THREE.Group] {
  const dark = mixed(hair, 0x1c1210, 0.5);
  const lip = mixed(skin, 0xa83a34, 0.62);
  const mood = (paint: (s: Sculptor) => void): THREE.Group => {
    const group = new THREE.Group();
    const s = new Sculptor(group);
    paint(s);
    s.close();
    head.add(group);
    return group;
  };
  const brow = (s: Sculptor, side: number, list: [number, number][]): void => void s.add(strand(list.map(([a, e]) => onHead(side * a, e, 0.0055)), [0.0085, 0.0098, 0.0078, 0.003], { flat: 0.65, rows: 12 }), dark);
  const line = (s: Sculptor, list: [number, number][], r = 0.005, color = dark): void => void s.add(strand(list.map(([a, e]) => onHead(a, e, 0.005)), [r * 0.5, r, r * 0.5], { rows: 10 }), color);
  const teeth = (s: Sculptor, half: number, top: number, low: number): void => {
    s.add(headPatch(-half, half, (a) => top - 1.5 * (a / half) ** 2, (a) => low + 1.5 * (a / half) ** 2, () => 0.003, 12, 3), 0x5d1f1f);
    s.add(headPatch(-half * 0.88, half * 0.88, (a) => top - 1.2 - 1.2 * (a / half) ** 2, (a) => low + 1.4 + 1.2 * (a / half) ** 2, () => 0.0048, 12, 2), 0xfffaf0);
    for (let k = -2; k <= 2; k += 1) line(s, [[k * half * 0.33, top - 1.6], [k * half * 0.33, low + 1.8]], 0.0016, 0xb9a58e);
    const rim = Array.from({ length: 13 }, (_, k) => (k / 12) * Math.PI * 2).map((t) => onHead(Math.cos(t) * half, (top + low) / 2 + Math.sin(t) * (top - low) * 0.5, 0.004));
    s.add(strand(rim, [0.0046, 0.0046], { rows: 24 }), lip);
  };
  const angry = mood((s) => {
    for (const side of [-1, 1]) brow(s, side, [[5.5, 11.5], [13, 14.5], [23, 20], [33, 21]]);
    for (const side of [-1, 1]) line(s, [[side * 2.2, 11], [side * 2.8, 15.5]], 0.0036, mixed(skin, 0x8a4a38, 0.45));
    teeth(s, 13, -19.5, -27);
  });
  const hit = mood((s) => {
    for (const side of [-1, 1]) {
      line(s, [[side * 31, 6.5], [side * 14, 0.5], [side * 31, -5.5]], 0.0085);
      brow(s, side, [[7, 19], [15, 18.5], [24, 16.5], [33, 12]]);
    }
    teeth(s, 15, -17.5, -30);
  });
  const out = mood((s) => {
    for (const side of [-1, 1]) {
      line(s, [[side * 13, 7], [side * 29, -7]], 0.0085);
      line(s, [[side * 29, 7], [side * 13, -7]], 0.0085);
      brow(s, side, [[8, 20], [15, 23], [24, 23], [32, 19]]);
    }
    s.add(headPatch(-9, 9, (a) => -24 + 5 * Math.sqrt(Math.max(0, 1 - (a / 9) ** 2)), (a) => -24 - 6 * Math.sqrt(Math.max(0, 1 - (a / 9) ** 2)) - 0.1, () => 0.003, 10, 4), 0x5d1f1f);
    s.add(pillow(0.034, 0.042, 0.014, 0.9, 12), 0xd9655c, { at: onHead(4, -30, 0.007), turn: [0.3, 0, 0.1] });
  });
  return [angry, hit, out];
}

export interface OpponentRig {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  head: THREE.Group;
  /** Offene Augen, nur im wütenden Gesicht. */
  eyes: THREE.Group[];
  angry: THREE.Group;
  hit: THREE.Group;
  out: THREE.Group;
  arms: [THREE.Group, THREE.Group];
  elbows: [THREE.Group, THREE.Group];
  legs: [THREE.Group, THREE.Group];
  knees: [THREE.Group, THREE.Group];
  ankles: [THREE.Group, THREE.Group];
  fist: THREE.Group;
  telegraph: THREE.Group;
  koStars: THREE.Group;
}

export function buildOpponentRig(shirt: number, seed: number): OpponentRig {
  const pick = <T>(list: readonly T[], salt: number): T => list[Math.abs(Math.imul(seed + salt * 101, 0x9e3779b1) >>> 7) % list.length]!;
  const skinIndex = pick([0, 1, 2, 3, 4, 5], 1);
  const hairIndex = skinIndex > 3 ? pick([0, 1], 2) : pick([0, 1, 2, 3, 4], 2);
  const config: AvatarConfig = {
    skin: skinIndex, hairColor: hairIndex, hairStyle: pick(["buzz", "mohawk", "short", "quiff"] as const, 3),
    expression: "cool", facialDetail: "none", shirtStyle: pick(["tee", "striped", "overalls"] as const, 4), shirtColor: 0,
    pantsColor: pick([0, 1, 4], 5), accessory: "none", backdrop: 0, bottomStyle: "jeans", shoeStyle: pick(["sneaker", "boots"] as const, 6), build: "sturdy", height: "medium",
  };
  const root = buildAvatarRig(config, { articulated: true, detail: 1, fighter: true, shirt });
  const parts = root.userData as Record<string, THREE.Group>;
  const pair = (name: string): [THREE.Group, THREE.Group] => [parts[`left${name}`]!, parts[`right${name}`]!];
  const hands = pair("Hand");
  hands.forEach((hand, k) => {
    hand.scale.setScalar(1.22);
    const s = new Sculptor(hand);
    sculptFist(s, k === 0 ? -1 : 1, SKINS[skinIndex]!);
    s.close();
  });
  const [angry, hit, out] = sculptMoods(parts.head!, SKINS[skinIndex]!, HAIRS[hairIndex]!);

  const telegraph = new THREE.Group();
  telegraph.visible = false;
  const flat = (geo: THREE.BufferGeometry, color: number, opacity: number): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity, depthTest: false }));
    mesh.renderOrder = 3;
    return mesh;
  };
  telegraph.add(flat(new THREE.RingGeometry(0.15, 0.2, 28), 0xf5b83a, 0.95), flat(new THREE.CircleGeometry(0.15, 24), 0xe8652d, 0.36));

  const koStars = new THREE.Group();
  koStars.position.y = 1.66;
  koStars.visible = false;
  const star = new THREE.Shape();
  for (let k = 0; k < 10; k += 1) {
    const a = (k / 10) * Math.PI * 2 + Math.PI / 2;
    const r = k % 2 ? 0.03 : 0.066;
    if (k === 0) star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const starGeo = new THREE.ExtrudeGeometry(star, { depth: 0.018, bevelEnabled: false });
  const starMat = new THREE.MeshBasicMaterial({ color: 0xf5b83a });
  for (let k = 0; k < 5; k += 1) {
    const mesh = new THREE.Mesh(starGeo, starMat);
    const a = (k / 5) * Math.PI * 2;
    mesh.position.set(Math.cos(a) * 0.32, Math.sin(a * 2) * 0.03, Math.sin(a) * 0.32);
    mesh.rotation.y = Math.PI / 2 - a;
    koStars.add(mesh);
  }
  parts.body!.add(koStars);

  return {
    root, hips: parts.hips!, spine: parts.spine!, head: parts.head!, eyes: root.userData.eyes as THREE.Group[], angry, hit, out,
    arms: pair("Arm"), elbows: pair("Elbow"), legs: pair("Leg"), knees: pair("Knee"), ankles: pair("Ankle"), fist: hands[1], telegraph, koStars,
  };
}

/** Eigener Unterarm vor der Kamera: Faust nach -z, Ärmel zum Betrachter. */
export function buildOwnArm(side: -1 | 1, shirt: number): THREE.Group {
  const skin = SKINS[1]!;
  const group = new THREE.Group();
  const arm = new THREE.Group();
  const s = new Sculptor(arm);
  // Aus Sicht der Figur ist rechts die andere Seite: Handrücken außen, Daumen innen.
  sculptFist(s, -side, skin);
  const fore = new Profile([{ y: 0.03, rx: 0.031, rz: 0.034 }, { y: 0.1, rx: 0.042, rz: 0.043 }, { y: 0.17, rx: 0.049, rz: 0.049 }, { y: 0.3, rx: 0.05, rz: 0.05 }]);
  s.add(fore.skin({ seg: 20, rows: 8 }), skin);
  const sleeve = new Profile([{ y: 0.135, rx: 0.058, rz: 0.059 }, { y: 0.22, rx: 0.062, rz: 0.063 }, { y: 0.4, rx: 0.07, rz: 0.072 }]);
  s.add(sleeve.skin({ seg: 22, rows: 12, round: 0.1, wave: (y, a) => 0.0025 * Math.sin(y * 85 + a) }), shirt);
  s.add(sleeve.band(0.13, 0.156, 0.004, 22, 2), mixed(shirt, 0x2a1626, 0.34));
  s.close();
  const g = -side;
  const roll = new THREE.Matrix4().makeRotationZ(side * 0.62);
  const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, g, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(g, 0, 0));
  arm.quaternion.setFromRotationMatrix(roll.multiply(basis));
  arm.scale.setScalar(1.3);
  arm.position.z = -0.06;
  group.add(arm);
  return group;
}
