/**
 * 0.203: Detailed 85cc Motocross Pitbike 3D model (Third-Person with elaborated AvatarRig rider + MX helmet)
 * and First-Person MX Cockpit (handlebars, number plate, front fender, levers & gloved hands).
 * Never uses placeholder stick-figures: always reuses buildAvatarRig from avatarBuilder.ts!
 */
import * as THREE from "three";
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

function makeWheel(radius: number, width: number): THREE.Group {
  const g = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.92, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd0d6dc, roughness: 0.35, metalness: 0.7 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.45, metalness: 0.6 });

  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.78, radius * 0.24, 8, 18), tireMat);
  tire.rotation.y = Math.PI / 2;
  g.add(tire);

  // Knobby tread lugs
  const lugGeo = new THREE.BoxGeometry(width * 0.95, 0.045, 0.055);
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const lug = new THREE.Mesh(lugGeo, tireMat);
    lug.position.set(0, Math.sin(a) * radius, Math.cos(a) * radius);
    lug.rotation.x = -a;
    g.add(lug);
  }

  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.56, 0.025, 6, 16), rimMat);
  rim.rotation.y = Math.PI / 2;
  g.add(rim);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, width * 1.15, 10), hubMat);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);

  // Spokes
  const spokeGeo = new THREE.CylinderGeometry(0.008, 0.008, radius * 1.1, 4);
  for (let i = 0; i < 4; i += 1) {
    const sp = new THREE.Mesh(spokeGeo, rimMat);
    sp.rotation.x = (i / 4) * Math.PI;
    g.add(sp);
  }
  return g;
}

/** Add a stylized MX helmet + peak visor + goggles on top of the elaborated AvatarRig's head. */
function attachMxHelmet(rider: THREE.Group, accentColor: number): void {
  const helmet = new THREE.Group();
  // Centered on the head joint, so the helmet turns with the head
  helmet.position.set(0, 0.03, 0.0);
  helmet.scale.setScalar(1.27);

  const shellMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.28, metalness: 0.16 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e4, roughness: 0.32, metalness: 0.1 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.72, metalness: 0.12 });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x22a8e6, roughness: 0.12, metalness: 0.65, emissive: 0x0a2e44, emissiveIntensity: 0.35 });

  // Main helmet dome
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.195, 14, 12), shellMat);
  dome.scale.set(0.95, 1.0, 1.08);
  helmet.add(dome);

  // Center racing stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.22, 0.34), stripeMat);
  stripe.position.set(0, 0.07, -0.01);
  helmet.add(stripe);

  // Chin guard (forward is +Z on AvatarRig)
  const chin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.18), shellMat);
  chin.position.set(0, -0.07, 0.14);
  chin.rotation.x = 0.2;
  helmet.add(chin);

  // MX peak visor
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.024, 0.20), stripeMat);
  visor.position.set(0, 0.13, 0.17);
  visor.rotation.x = -0.14;
  helmet.add(visor);

  // Goggles frame & iridescent lens
  const gFrame = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.085, 0.07), darkMat);
  gFrame.position.set(0, 0.02, 0.175);
  helmet.add(gFrame);

  const gLens = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.058, 0.03), lensMat);
  gLens.position.set(0, 0.02, 0.205);
  helmet.add(gLens);

  ((rider.userData.head as THREE.Group | undefined) ?? rider).add(helmet);
}

/**
 * Build a complete 85cc Motocross Pitbike (+Z forward, Y up) with optional elaborated AvatarRig rider.
 */
export function buildPitbikeGroup(
  accentColor = 0xd94b26,
  options?: { withRider?: boolean; riderConfig?: AvatarConfig; riderSeed?: number },
): PitbikeRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.36, metalness: 0.12 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.45, metalness: 0.05 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.48, metalness: 0.6 });
  const forkMat = new THREE.MeshStandardMaterial({ color: 0xd9a938, roughness: 0.28, metalness: 0.78 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc8d0d8, roughness: 0.22, metalness: 0.85 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.88, metalness: 0.04 });

  // Wheels: rear (0.28m) at z = -0.58, front (0.31m) at z = +0.62
  const rearWheel = makeWheel(0.28, 0.12);
  rearWheel.position.set(0, 0.28, -0.58);
  body.add(rearWheel);

  const frontWheel = makeWheel(0.31, 0.10);
  frontWheel.position.set(0, 0.31, 0.62);
  body.add(frontWheel);

  // Rear swingarm & monoshock
  const swingL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, 0.56), chromeMat);
  swingL.position.set(-0.085, 0.32, -0.34);
  swingL.rotation.x = -0.14;
  const swingR = swingL.clone();
  swingR.position.x = 0.085;
  body.add(swingL, swingR);

  const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 8), accentMat);
  shock.position.set(0, 0.50, -0.22);
  shock.rotation.x = 0.48;
  body.add(shock);

  // Main tubular frame & 85cc 2-stroke engine block
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.24, 0.28), chromeMat);
  engine.position.set(0, 0.38, -0.02);
  body.add(engine);

  const cylHead = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.18, 10), frameMat);
  cylHead.position.set(0, 0.55, 0.05);
  cylHead.rotation.x = 0.22;
  body.add(cylHead);

  // 2-stroke expansion chamber exhaust pipe + silencer
  const pipeFront = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.026, 0.36, 8), chromeMat);
  pipeFront.position.set(0.11, 0.45, 0.12);
  pipeFront.rotation.set(0.95, 0, -0.22);
  body.add(pipeFront);

  const silencer = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.38, 8), frameMat);
  silencer.position.set(0.12, 0.60, -0.44);
  silencer.rotation.x = Math.PI / 2 - 0.24;
  body.add(silencer);

  // Fuel tank & radiator shrouds
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.17, 0.36), accentMat);
  tank.position.set(0, 0.72, 0.16);
  tank.rotation.x = -0.18;
  body.add(tank);

  const shroudL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 0.26), accentMat);
  shroudL.position.set(-0.125, 0.66, 0.24);
  shroudL.rotation.set(-0.22, 0.18, 0);
  const shroudR = shroudL.clone();
  shroudR.position.x = 0.125;
  shroudR.rotation.y = -0.18;
  body.add(shroudL, shroudR);

  // Contoured MX seat + high rear fender + side number plates
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.56), seatMat);
  seat.position.set(0, 0.74, -0.18);
  seat.rotation.x = 0.06;
  body.add(seat);

  const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.42), accentMat);
  rearFender.position.set(0, 0.74, -0.62);
  rearFender.rotation.x = -0.26;
  body.add(rearFender);

  const plateL = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.14, 0.28), whiteMat);
  plateL.position.set(-0.115, 0.64, -0.36);
  const plateR = plateL.clone();
  plateR.position.x = 0.115;
  body.add(plateL, plateR);

  // Footpegs
  const pegs = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.03, 0.05), frameMat);
  pegs.position.set(0, 0.37, -0.06);
  body.add(pegs);

  // Steering assembly (forks, triple clamp, front fender, number plate, handlebars)
  const bars = new THREE.Group();
  bars.position.set(0, 0.78, 0.38);
  body.add(bars);

  const forkL = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.64, 8), forkMat);
  forkL.position.set(-0.085, -0.22, 0.12);
  forkL.rotation.x = -0.40;
  const forkR = forkL.clone();
  forkR.position.x = 0.085;
  bars.add(forkL, forkR);

  const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.42), accentMat);
  frontFender.position.set(0, -0.10, 0.26);
  frontFender.rotation.x = 0.12;
  bars.add(frontFender);

  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.22, 0.035), whiteMat);
  frontPlate.position.set(0, 0.04, 0.11);
  frontPlate.rotation.x = -0.22;
  bars.add(frontPlate);

  const barTube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.68, 8), chromeMat);
  barTube.rotation.z = Math.PI / 2;
  barTube.position.set(0, 0.16, 0.0);
  bars.add(barTube);

  const barPad = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.20, 8), accentMat);
  barPad.rotation.z = Math.PI / 2;
  barPad.position.set(0, 0.16, 0.0);
  bars.add(barPad);

  const gripGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.13, 8);
  const gripL = new THREE.Mesh(gripGeo, seatMat);
  gripL.rotation.z = Math.PI / 2;
  gripL.position.set(-0.30, 0.16, 0.0);
  const gripR = gripL.clone();
  gripR.position.x = 0.30;
  bars.add(gripL, gripR);

  // Elaborated character model rider (NEVER placeholder boxes!)
  let rider: THREE.Group | null = null;
  if (options?.withRider !== false) {
    const cfg = options?.riderConfig ?? defaultAvatarForSeed("mx-" + String(options?.riderSeed ?? 85));
    // Race suit: nobody rides motocross in a dress or shorts
    rider = buildAvatarRig({ ...cfg, shirtStyle: "striped", bottomStyle: "cargo", shoeStyle: "boots" }, { articulated: true });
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
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xc2cbd4, roughness: 0.25, metalness: 0.82 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.8, metalness: 0.1 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.72, metalness: 0.06 });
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

  const forkCapMat = new THREE.MeshStandardMaterial({ color: 0xd9a938, roughness: 0.25, metalness: 0.8 });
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
