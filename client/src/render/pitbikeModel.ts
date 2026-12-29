/**
 * 0.203: Detailed 85cc Motocross Pitbike 3D model (Third-Person with elaborated AvatarRig rider + MX helmet)
 * and First-Person MX Cockpit (handlebars, number plate, front fender, levers & gloved hands).
 * Never uses placeholder stick-figures: always reuses buildAvatarRig from avatarBuilder.ts!
 */
import { HUE, Yard, type P3 } from "./shipyard.ts";
import * as THREE from "three";
import { buildMxHelmet } from "./riderGear.ts";
import { buildAvatarRig } from "../render/avatarBuilder.ts";
import { poseSitting } from "./riderRig.ts";
import { defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";

export interface PitbikeRig {
  root: THREE.Group;
  body: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  bars: THREE.Group;
  rider: THREE.Group | null;
}

export interface PitbikeCockpitRig {
  root: THREE.Group;
  bars: THREE.Group;
}

const vehiclePaint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 });

/** Speichenrad mit Stollenreifen in einem Netz, dreht um x. */
export function makeWheel(radius: number, width: number, rimColor: number): THREE.Group {
  const y = new Yard();
  // Reifen mit rechteckigem Querschnitt und Stollen
  const lathe = new THREE.LatheGeometry(
    [[0.68, 0.36], [0.92, 0.46], [0.97, 0.22], [0.97, -0.22], [0.92, -0.46], [0.68, -0.36], [0.68, 0.36]].map(([r, h]) => new THREE.Vector2(radius * r!, width * h!)).reverse(),
    20,
  );
  y.geo(lathe, HUE.plumDark, [0, 0, 0], [0, 0, Math.PI / 2]);
  for (let i = 0; i < 20; i += 1) {
    const a = (i / 20) * Math.PI * 2;
    const x = i % 2 ? 0 : width * 0.3;
    for (const side of i % 2 ? [0] : [-1, 1]) y.box([side * x, Math.sin(a) * radius * 0.985, Math.cos(a) * radius * 0.985], [width * (i % 2 ? 0.42 : 0.3), radius * 0.09, radius * 0.13], 0x352a33, [-a + Math.PI / 2, 0, 0]);
  }
  y.geo(new THREE.TorusGeometry(radius * 0.66, radius * 0.06, 6, 20), rimColor, [0, 0, 0], [0, Math.PI / 2, 0]);
  y.cyl([0, 0, 0], radius * 0.15, width * 1.2, HUE.plum, [0, 0, Math.PI / 2], 9).cyl([0, 0, 0], radius * 0.05, width * 1.6, HUE.steel, [0, 0, Math.PI / 2], 6);
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const lean = i % 2 ? 0.22 : -0.22;
    const side = i % 4 < 2 ? 1 : -1;
    y.bar([side * width * 0.36, Math.sin(a + lean) * radius * 0.14, Math.cos(a + lean) * radius * 0.14], [0, Math.sin(a) * radius * 0.65, Math.cos(a) * radius * 0.65], radius * 0.016, HUE.steel, 3);
  }
  y.geo(new THREE.TorusGeometry(radius * 0.36, radius * 0.035, 3, 14), HUE.stone, [width * 0.52, 0, 0], [0, Math.PI / 2, 0]);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(y.done(), vehiclePaint));
  return g;
}

/** Bauteil aus Querschnitten [z, y, halbe Breite unten, Höhe, halbe Breite oben]: Tank, Sitzbank, Schutzbleche. */
export function loft(y: Yard, rows: readonly (readonly [number, number, number, number, number?])[], color: number, top = color): void {
  const ring = ([z, h, w, t, wTop]: readonly [number, number, number, number, number?]): P3[] => {
    const k = wTop ?? w * 0.55;
    return [[w, h, z], [w, h + t * 0.55, z], [k, h + t, z], [-k, h + t, z], [-w, h + t * 0.55, z], [-w, h, z]];
  };
  for (let i = 0; i < rows.length - 1; i += 1) {
    const [a, b] = [ring(rows[i]!), ring(rows[i + 1]!)];
    for (let k = 0; k < 6; k += 1) {
      const n = (k + 1) % 6;
      y.quad(a[k]!, a[n]!, b[n]!, b[k]!, k >= 1 && k <= 3 ? top : color);
    }
  }
  for (const [row, flip] of [[rows[0]!, false], [rows[rows.length - 1]!, true]] as const) {
    const r = ring(row);
    for (let k = 1; k < 5; k += 1) flip ? y.tri(r[0]!, r[k]!, r[k + 1]!, color) : y.tri(r[0]!, r[k + 1]!, r[k]!, color);
  }
}

/** Startnummer aus Strichen auf einer Tafel; `right` und `up` spannen die Tafel auf. */
function plateNumber(y: Yard, digits: string, at: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, size: number, color: number): void {
  const SEG: Record<string, string> = { "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgecd", "7": "abc", "8": "abcdefg", "9": "abcdfg" };
  const LINE: Record<string, [number, number, number, number]> = { a: [0, 2, 1, 2], b: [1, 2, 1, 1], c: [1, 1, 1, 0], d: [0, 0, 1, 0], e: [0, 1, 0, 0], f: [0, 2, 0, 1], g: [0, 1, 1, 1] };
  const out = new THREE.Vector3().crossVectors(right, up).multiplyScalar(0.004);
  const point = (u: number, v: number): P3 => at.clone().addScaledVector(right, u * size).addScaledVector(up, v * size).add(out).toArray() as [number, number, number];
  [...digits].forEach((digit, i) => {
    const u0 = (i - digits.length / 2) * 0.78 + 0.12;
    for (const s of SEG[digit] ?? "") {
      const [x0, y0, x1, y1] = LINE[s]!;
      const [ua, ub] = [u0 + x0 * 0.5 - 0.07, u0 + x1 * 0.5 + 0.07];
      const [va, vb] = [(Math.min(y0, y1) - 1) * 0.5 - 0.07, (Math.max(y0, y1) - 1) * 0.5 + 0.07];
      y.quad(point(ua, va), point(ub, va), point(ub, vb), point(ua, vb), color);
    }
  });
}

/** Add a stylized MX helmet + peak visor + goggles on top of the elaborated AvatarRig's head. */
function attachMxHelmet(rider: THREE.Group, accentColor: number): void {
  const helmet = buildMxHelmet(accentColor);

  ((rider.userData.head as THREE.Group | undefined) ?? rider).add(helmet);
}

/**
 * Build a complete 85cc Motocross Pitbike (+Z forward, Y up) with optional elaborated AvatarRig rider.
 */
export function buildPitbikeGroup(
  accentColor = 0xd94b26,
  options?: { withRider?: boolean; riderConfig?: AvatarConfig; riderSeed?: number; detail?: number },
): PitbikeRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const accentDark = new THREE.Color(accentColor).multiplyScalar(0.62).getHex();

  // Wheels: rear (0.28m) at z = -0.58, front (0.31m) at z = +0.62
  const rearWheel = makeWheel(0.28, 0.12, HUE.yellow);
  rearWheel.position.set(0, 0.28, -0.58);
  body.add(rearWheel);

  const frontWheel = makeWheel(0.31, 0.1, HUE.yellow);
  frontWheel.position.set(0, 0.31, 0.62);
  body.add(frontWheel);

  const y = new Yard();
  // Schwinge, Kette, Federbein
  for (const side of [-1, 1]) {
    y.bar([side * 0.09, 0.28, -0.6], [side * 0.075, 0.38, -0.1], 0.026, HUE.steel, 5);
    y.box([side * 0.092, 0.28, -0.6], [0.03, 0.07, 0.11], HUE.stone);
  }
  y.bar([0.075, 0.33, -0.58], [0.075, 0.42, -0.1], 0.008, HUE.plumDark, 3).bar([0.075, 0.22, -0.56], [0.075, 0.33, -0.1], 0.008, HUE.plumDark, 3);
  y.bar([0, 0.37, -0.3], [0, 0.68, -0.14], 0.018, HUE.steel, 6);
  for (let i = 0; i < 5; i += 1) y.geo(new THREE.TorusGeometry(0.034, 0.011, 4, 8), HUE.yellow, [0, 0.43 + i * 0.045, -0.27 + i * 0.023], [Math.PI / 2 - 0.48, 0, 0]);
  // Rahmen: Unterzüge, Oberrohr, Heckrahmen
  for (const side of [-1, 1]) {
    y.bar([side * 0.03, 0.74, 0.34], [side * 0.08, 0.28, 0.16], 0.02, accentDark, 6).bar([side * 0.08, 0.28, 0.16], [side * 0.085, 0.27, -0.12], 0.02, accentDark, 6);
    y.bar([side * 0.085, 0.27, -0.12], [side * 0.07, 0.66, -0.14], 0.02, accentDark, 6).bar([side * 0.07, 0.68, -0.1], [side * 0.06, 0.74, -0.52], 0.015, accentDark, 5);
    y.bar([side * 0.07, 0.42, -0.14], [side * 0.06, 0.72, -0.46], 0.013, accentDark, 5);
  }
  y.bar([0, 0.76, 0.34], [0, 0.66, -0.12], 0.026, accentDark, 6);
  // Motor: Gehäuse, Deckel, Zylinder mit Kühlrippen, Kickstarter
  y.block([0, 0.27, 0.0], [0.17, 0.17, 0.3], HUE.stone, 0.03);
  for (const side of [-1, 1]) y.cyl([side * 0.095, 0.36, -0.04], 0.075, 0.03, HUE.steel, [0, 0, Math.PI / 2], 10).cyl([side * 0.113, 0.36, -0.04], 0.03, 0.012, HUE.yellow, [0, 0, Math.PI / 2], 8);
  for (let i = 0; i < 6; i += 1) y.box([0, 0.46 + i * 0.026, 0.07 + i * 0.006], [i === 5 ? 0.1 : 0.145, 0.015, i === 5 ? 0.1 : 0.15], i === 5 ? HUE.brick : HUE.steel, [0.2, 0, 0]);
  y.box([0, 0.53, 0.09], [0.1, 0.16, 0.1], HUE.stone, [0.2, 0, 0]).bar([0.12, 0.36, -0.04], [0.15, 0.5, -0.14], 0.011, HUE.steel, 5);
  // Auspuff: Krümmer mit Bauch, Endrohr
  const pipe: [P3, number][] = [[[0.03, 0.52, 0.16], 0.02], [[0.09, 0.4, 0.26], 0.03], [[0.135, 0.38, 0.12], 0.045], [[0.135, 0.5, -0.06], 0.045], [[0.125, 0.58, -0.22], 0.024], [[0.125, 0.62, -0.34], 0.022]];
  for (let i = 0; i < pipe.length - 1; i += 1) {
    const [[p, r], [q, r2]] = [pipe[i]!, pipe[i + 1]!];
    const [v, w] = [new THREE.Vector3(...p), new THREE.Vector3(...q)];
    const g = new THREE.CylinderGeometry(r2, r, v.distanceTo(w) + 0.012, 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), w.clone().sub(v).normalize()));
    y.geo(g, HUE.steel, v.add(w).multiplyScalar(0.5).toArray() as [number, number, number]);
  }
  y.bar([0.125, 0.61, -0.32], [0.125, 0.7, -0.66], 0.036, HUE.plum, 8).bar([0.125, 0.7, -0.66], [0.125, 0.708, -0.69], 0.024, HUE.yellow, 6);
  // Tank, Kühlerverkleidung, Sitzbank, Heck
  loft(y, [[-0.06, 0.69, 0.075, 0.09], [0.08, 0.67, 0.105, 0.16], [0.24, 0.68, 0.105, 0.17], [0.36, 0.73, 0.05, 0.1]], accentColor);
  y.cyl([0, 0.855, 0.17], 0.035, 0.03, HUE.plum, undefined, 8);
  for (const side of [-1, 1]) {
    const shroud: P3[] = [[side * 0.115, 0.8, 0.1], [side * 0.1, 0.62, 0.06], [side * 0.13, 0.5, 0.24], [side * 0.165, 0.62, 0.42], [side * 0.14, 0.78, 0.38]];
    for (let k = 1; k < 4; k += 1) for (const flip of [false, true]) flip === side > 0 ? y.tri(shroud[0]!, shroud[k]!, shroud[k + 1]!, accentColor) : y.tri(shroud[0]!, shroud[k + 1]!, shroud[k]!, accentColor);
    const s2: P3[] = [[side * 0.128, 0.73, 0.14], [side * 0.137, 0.6, 0.18], [side * 0.163, 0.66, 0.37], [side * 0.152, 0.74, 0.36]];
    if (side > 0) y.quad(s2[1]!, s2[0]!, s2[3]!, s2[2]!, HUE.white);
    else y.quad(s2[0]!, s2[1]!, s2[2]!, s2[3]!, HUE.white);
    // Seitentafel mit Startnummer
    const p: P3[] = [[side * 0.09, 0.7, -0.16], [side * 0.098, 0.52, -0.2], [side * 0.098, 0.6, -0.5], [side * 0.075, 0.74, -0.52]];
    for (const flip of [false, true]) flip === side > 0 ? y.quad(p[0]!, p[1]!, p[2]!, p[3]!, HUE.white) : y.quad(p[3]!, p[2]!, p[1]!, p[0]!, HUE.white);
    plateNumber(y, "85", new THREE.Vector3(side * 0.099, 0.64, -0.32), new THREE.Vector3(0, 0, -side), new THREE.Vector3(0, 1, 0), 0.1, HUE.plumDark);
  }
  loft(y, [[0.1, 0.78, 0.06, 0.06], [0.0, 0.745, 0.085, 0.07], [-0.2, 0.725, 0.09, 0.07], [-0.44, 0.745, 0.08, 0.06], [-0.5, 0.76, 0.05, 0.035]], HUE.plum, HUE.plumDark);
  y.box([0, 0.8, -0.2], [0.13, 0.008, 0.02], HUE.yellow);
  loft(y, [[-0.36, 0.71, 0.075, 0.035], [-0.6, 0.76, 0.085, 0.035], [-0.82, 0.85, 0.06, 0.022]], accentColor);
  // Fußrasten
  y.box([0, 0.36, -0.06], [0.42, 0.022, 0.045], HUE.plum);
  for (const side of [-1, 1]) y.box([side * 0.2, 0.372, -0.06], [0.1, 0.02, 0.06], HUE.steel);
  body.add(new THREE.Mesh(y.done(), vehiclePaint));

  // Steering assembly (forks, triple clamp, front fender, number plate, handlebars)
  const bars = new THREE.Group();
  bars.position.set(0, 0.78, 0.38);
  body.add(bars);
  const f = new Yard();
  for (const side of [-1, 1]) {
    f.bar([side * 0.082, 0.1, -0.02], [side * 0.082, -0.2, 0.108], 0.026, HUE.yellow, 7).bar([side * 0.082, -0.18, 0.1], [side * 0.082, -0.47, 0.235], 0.019, HUE.steel, 7);
    f.box([side * 0.082, -0.46, 0.235], [0.045, 0.08, 0.06], HUE.plum);
    f.bar([side * 0.05, 0.1, 0.0], [side * 0.16, 0.17, 0.0], 0.015, HUE.steel, 6).bar([side * 0.16, 0.17, 0.0], [side * 0.34, 0.16, -0.02], 0.015, HUE.steel, 6);
    f.bar([side * 0.235, 0.163, -0.01], [side * 0.36, 0.16, -0.022], 0.022, HUE.plumDark, 7);
    f.bar([side * 0.2, 0.165, 0.03], [side * 0.32, 0.15, 0.055], 0.007, HUE.steel, 4).box([side * 0.205, 0.165, 0.015], [0.03, 0.035, 0.04], HUE.plum);
  }
  f.box([0, 0.08, -0.01], [0.22, 0.03, 0.07], HUE.stone).box([0, -0.08, 0.055], [0.22, 0.035, 0.07], HUE.stone);
  f.bar([-0.12, 0.155, 0.01], [0.12, 0.155, 0.01], 0.033, accentColor, 8).box([0, 0.162, 0.01], [0.09, 0.056, 0.058], HUE.white);
  // Nummerntafel vorn mit abgeschrägten Ecken
  const up = new THREE.Vector3(0, Math.cos(0.26), -Math.sin(0.26));
  const right = new THREE.Vector3(1, 0, 0);
  const face = new THREE.Vector3(0, 0.03, 0.105);
  const outline = [[-0.07, -0.13], [0.07, -0.13], [0.11, 0.03], [0.09, 0.12], [-0.09, 0.12], [-0.11, 0.03]].map(([u, v]): P3 => face.clone().addScaledVector(right, u!).addScaledVector(up, v!).toArray() as [number, number, number]);
  for (let k = 1; k < 5; k += 1) f.tri(outline[0]!, outline[k]!, outline[k + 1]!, HUE.white).tri(outline[0]!, outline[k + 1]!, outline[k]!, HUE.white);
  plateNumber(f, "85", face, right, up, 0.11, accentDark);
  loft(f, [[0.02, -0.12, 0.05, 0.03], [0.16, -0.095, 0.078, 0.034], [0.34, -0.12, 0.08, 0.034], [0.52, -0.2, 0.05, 0.022]], accentColor);
  f.bar([-0.09, 0.06, 0.09], [-0.085, -0.3, 0.17], 0.007, HUE.plumDark, 3);
  bars.add(new THREE.Mesh(f.done(), vehiclePaint));

  // Elaborated character model rider (NEVER placeholder boxes!)
  let rider: THREE.Group | null = null;
  if (options?.withRider !== false) {
    const cfg = options?.riderConfig ?? defaultAvatarForSeed("mx-" + String(options?.riderSeed ?? 85));
    // Race suit: nobody rides motocross in a dress or shorts
    rider = buildAvatarRig({ ...cfg, shirtStyle: "striped", bottomStyle: "cargo", shoeStyle: "boots", accessory: "none", hairStyle: cfg.hairStyle === "long" || cfg.hairStyle === "braid" ? cfg.hairStyle : "buzz" }, { articulated: true, detail: options?.detail });
    // Compact MX stance: seat under the hips, boots on the pegs, hands on the grips
    rider.scale.setScalar(0.74);
    rider.position.set(0, 0.37, -0.04);
    poseSitting(rider, { foot: [0.21, 0.02, -0.03], hand: [0.4, 0.78, 0.55], bend: 0.72, kneesOut: 0.35 });
    attachMxHelmet(rider, accentColor);
    body.add(rider);
  }

  return { root, body, frontWheel, rearWheel, bars, rider };
}

/**
 * First-Person 85cc Pitbike Cockpit: mounted directly to the camera (camera looks down -Z).
 * Shows wide MX handlebars, crossbar pad, front number plate, high front fender, brake/clutch levers & gloved hands.
 */
export function buildPitbikeCockpit(accentColor = 0xd94b26): PitbikeCockpitRig {
  const root = new THREE.Group();
  const bars = new THREE.Group();
  // Positioned cleanly in lower-center viewport so both mobile (375x812) and desktop (1280x800) show full bars + hands!
  bars.position.set(0, -0.40, -0.68);
  root.add(bars);

  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.34, metalness: 0.14 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.42, metalness: 0.06 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xcfc6bf, roughness: 0.25, metalness: 0.82 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x41343f, roughness: 0.8, metalness: 0.1 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x5b4c58, roughness: 0.72, metalness: 0.06 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.55, metalness: 0.08 });

  // Main handlebar tube
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.74, 10), metalMat);
  tube.rotation.z = Math.PI / 2;
  bars.add(tube);

  // Crossbar + MX foam pad
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 10), accentMat);
  pad.rotation.z = Math.PI / 2;
  pad.position.set(0, 0.03, -0.01);
  bars.add(pad);

  const padStripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.075), whiteMat);
  padStripe.position.set(0, 0.045, -0.005);
  bars.add(padStripe);

  // Triple clamp + fork tops
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.08), metalMat);
  clamp.position.set(0, -0.055, -0.04);
  bars.add(clamp);

  const forkCapMat = new THREE.MeshStandardMaterial({ color: 0xf5b83a, roughness: 0.25, metalness: 0.8 });
  for (const sx of [-0.095, 0.095]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.06, 10), forkCapMat);
    cap.position.set(sx, -0.04, -0.04);
    bars.add(cap);
  }

  // Front number plate & high front fender peeking ahead
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.20, 0.03), whiteMat);
  plate.position.set(0, -0.08, -0.13);
  plate.rotation.x = 0.26;
  bars.add(plate);

  const fender = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.34), accentMat);
  fender.position.set(0, -0.22, -0.32);
  fender.rotation.x = -0.08;
  bars.add(fender);

  // Rubber grips, brake/clutch levers & gloved hands + forearms
  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.14, 10), darkMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(side * 0.31, 0, 0);
    bars.add(grip);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.024), metalMat);
    lever.position.set(side * 0.24, -0.005, -0.042);
    lever.rotation.y = side * 0.16;
    bars.add(lever);

    // Gloved hand gripping the bar
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.072, 0.088), gloveMat);
    hand.position.set(side * 0.30, 0.014, 0.015);
    bars.add(hand);

    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.022, 0.032), cuffMat);
    knuckle.position.set(side * 0.30, 0.048, -0.01);
    bars.add(knuckle);

    // Forearm sleeve angling back toward rider shoulders
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.34, 8), cuffMat);
    arm.position.set(side * 0.33, -0.07, 0.18);
    arm.rotation.set(Math.PI / 2 - 0.38, 0, side * -0.18);
    bars.add(arm);
  }

  return { root, bars };
}
