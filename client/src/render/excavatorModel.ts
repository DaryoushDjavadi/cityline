import * as THREE from "three";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";

export interface ExcavatorPose {
  turretYaw: number;
  boomAngle: number;
  stickAngle: number;
  bucketAngle: number;
  bucketFill: number; // 0..1
  trackPhaseL: number;
  trackPhaseR: number;
}

export interface ExcavatorRig {
  root: THREE.Group;
  turret: THREE.Group;
  boomPivot: THREE.Group;
  stickPivot: THREE.Group;
  bucketPivot: THREE.Group;
  bucketTip: THREE.Object3D;
  cabEye: THREE.Object3D;
  dirtMound: THREE.Mesh;
  operatorGroup: THREE.Group;
  setPose: (pose: ExcavatorPose) => void;
  setFirstPerson: (is1P: boolean) => void;
  getBucketTipWorld: (out: THREE.Vector3) => THREE.Vector3;
  getCabEyeWorld: (out: THREE.Vector3) => THREE.Vector3;
}

/** Attach an industrial hard hat + hi-vis safety vest overlay to the elaborated AvatarRig. */
function dressOperator(avatar: THREE.Group): void {
  const hatMat = new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.3, metalness: 0.12 });
  const brimMat = new THREE.MeshStandardMaterial({ color: 0xd99b04, roughness: 0.34, metalness: 0.1 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xf0651a, roughness: 0.65, metalness: 0.05 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xeaf0c8, roughness: 0.35, metalness: 0.25 });

  // Hard hat sitting cleanly atop the character's head (~1.42m)
  const hat = new THREE.Group();
  hat.position.set(0, 1.44, 0.01);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.185, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hatMat);
  hat.add(dome);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.026, 16), brimMat);
  brim.position.set(0, 0.01, 0.025);
  hat.add(brim);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.28), hatMat);
  ridge.position.set(0, 0.165, 0);
  hat.add(ridge);
  avatar.add(hat);

  // Hi-vis work vest around torso
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.24), vestMat);
  vest.position.set(0, 0.92, 0);
  avatar.add(vest);
  for (const sy of [0.80, 0.98]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.04, 0.25), stripeMat);
    stripe.position.set(0, sy, 0);
    avatar.add(stripe);
  }
}

/**
 * 0.205: Detailed 3D industrial Kettenbagger (tracked excavator) with rotating cab,
 * 3-part hydraulic arm (boom + stick + tilting bucket with visible dirt mound),
 * and a real resident AvatarRig operator wearing hard hat & hi-vis vest.
 * Facing +Z when yaw = 0. Scale is tuned cleanly to Cityline's 10-unit city tiles.
 */
export function buildExcavatorRig(operatorConfig?: AvatarConfig): ExcavatorRig {
  const root = new THREE.Group();
  root.name = "cityline-excavator";

  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xe6a817, roughness: 0.36, metalness: 0.22 });
  const yellowDarkMat = new THREE.MeshStandardMaterial({ color: 0xc2880d, roughness: 0.44, metalness: 0.2 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.62, metalness: 0.45 });
  const trackMat = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.9, metalness: 0.15 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd6dce2, roughness: 0.18, metalness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x8ec4d8, roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.34 });
  const hazardMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.55, metalness: 0.2 });
  const dirtMat = new THREE.MeshStandardMaterial({ color: 0x7e4e2a, roughness: 0.96, metalness: 0.02 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff2c2, emissive: 0xffd268, emissiveIntensity: 0.6, roughness: 0.2 });

  // 1. Undercarriage & Left/Right Tracks
  const under = new THREE.Group();
  root.add(under);

  const trackLugsL: THREE.Mesh[] = [];
  const trackLugsR: THREE.Mesh[] = [];
  const lugGeo = new THREE.BoxGeometry(0.68, 0.06, 0.16);

  for (const side of [-1, 1] as const) {
    const xPos = side * 1.12;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 3.2), darkSteelMat);
    beam.position.set(xPos, 0.48, 0);
    beam.castShadow = true;
    beam.receiveShadow = true;
    under.add(beam);

    // Front & rear sprockets/idlers
    for (const zEnd of [-1.52, 1.52]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.62, 14), trackMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(xPos, 0.44, zEnd);
      wheel.castShadow = true;
      under.add(wheel);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.66, 10), yellowDarkMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(xPos, 0.44, zEnd);
      under.add(hub);
    }

    // Track belt top & bottom shells
    const beltTop = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 3.08), trackMat);
    beltTop.position.set(xPos, 0.84, 0);
    under.add(beltTop);
    const beltBot = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 3.08), trackMat);
    beltBot.position.set(xPos, 0.06, 0);
    under.add(beltBot);

    // Animated tread lugs along top belt
    const lugs = side < 0 ? trackLugsL : trackLugsR;
    for (let i = 0; i < 8; i += 1) {
      const lug = new THREE.Mesh(lugGeo, darkSteelMat);
      lug.position.set(xPos, 0.90, -1.4 + (i / 8) * 2.8);
      under.add(lug);
      lugs.push(lug);
    }
  }

  // Center axle & slew ring
  const axle = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.36, 1.6), darkSteelMat);
  axle.position.set(0, 0.56, 0);
  axle.castShadow = true;
  under.add(axle);

  const slewRing = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.96, 0.24, 18), darkSteelMat);
  slewRing.position.set(0, 0.86, 0);
  under.add(slewRing);

  // 2. Rotating Upper House / Cab (Turret)
  const turret = new THREE.Group();
  turret.position.set(0, 0.98, 0);
  root.add(turret);

  // Main deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.34, 3.25), darkSteelMat);
  deck.position.set(0, 0.17, -0.2);
  deck.castShadow = true;
  turret.add(deck);

  // Engine hood (right & rear)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.92, 2.25), yellowMat);
  hood.position.set(0.52, 0.78, -0.58);
  hood.castShadow = true;
  turret.add(hood);

  // Rear counterweight with hazard stripes
  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.88, 0.72), yellowDarkMat);
  counter.position.set(0, 0.76, -1.66);
  counter.castShadow = true;
  turret.add(counter);

  for (let i = -2; i <= 2; i += 1) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.04), hazardMat);
    stripe.position.set(i * 0.44, 0.66, -2.03);
    stripe.rotation.z = 0.35;
    turret.add(stripe);
  }

  // Exhaust stack
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.95, 8), darkSteelMat);
  exhaust.position.set(0.88, 1.56, -1.15);
  turret.add(exhaust);

  // Glass Cab (left side, facing +Z so operator sees the arm right beside/in front of them!)
  const cab = new THREE.Group();
  cab.position.set(-0.56, 0.34, 0.35);
  turret.add(cab);

  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.1, 1.55), darkSteelMat);
  cabFloor.position.set(0, 0.05, 0);
  cab.add(cabFloor);

  // Rollbar / 4 pillars
  const pillarGeo = new THREE.BoxGeometry(0.08, 1.62, 0.08);
  for (const [px, pz] of [[-0.54, -0.72], [0.54, -0.72], [-0.54, 0.72], [0.54, 0.72]] as const) {
    const p = new THREE.Mesh(pillarGeo, darkSteelMat);
    p.position.set(px, 0.88, pz);
    p.castShadow = true;
    cab.add(p);
  }

  // Cab roof + worklights
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.12, 1.64), yellowMat);
  roof.position.set(0, 1.72, 0);
  roof.castShadow = true;
  cab.add(roof);

  for (const lx of [-0.34, 0.34]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.11, 0.1), lampMat);
    lamp.position.set(lx, 1.74, 0.84);
    cab.add(lamp);
  }

  // Tinted glass panels (front, left, right, back)
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.45), glassMat);
  frontGlass.position.set(0, 0.92, 0.74);
  cab.add(frontGlass);
  const leftGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 1.45), glassMat);
  leftGlass.position.set(-0.56, 0.92, 0);
  leftGlass.rotation.y = -Math.PI / 2;
  cab.add(leftGlass);
  const rightGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 1.45), glassMat);
  rightGlass.position.set(0.56, 0.92, 0);
  rightGlass.rotation.y = Math.PI / 2;
  cab.add(rightGlass);

  // Operator seat & dual joystick levers inside cab
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.56, 0.48), darkSteelMat);
  seat.position.set(0, 0.44, -0.22);
  cab.add(seat);
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.42, 0.34), darkSteelMat);
  consoleBox.position.set(0, 0.34, 0.48);
  cab.add(consoleBox);
  for (const jx of [-0.28, 0.28]) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 6), darkSteelMat);
    stick.position.set(jx, 0.68, 0.36);
    stick.rotation.x = -0.22;
    cab.add(stick);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), yellowMat);
    knob.position.set(jx, 0.84, 0.32);
    cab.add(knob);
  }

  // Real polished resident character model (AvatarRig) seated in the cab!
  const operatorGroup = new THREE.Group();
  const avatar = buildAvatarRig(operatorConfig ?? defaultAvatarForSeed("excavator-205"));
  dressOperator(avatar);
  avatar.scale.setScalar(0.82);
  // Seated position inside cab
  avatar.position.set(0, 0.12, -0.14);
  operatorGroup.add(avatar);
  cab.add(operatorGroup);

  // First-Person camera eye anchor inside cab (looking forward at the boom & bucket!)
  const cabEye = new THREE.Object3D();
  cabEye.position.set(0, 1.32, 0.16);
  cab.add(cabEye);

  // 3. Articulated 3-Part Hydraulic Arm (mounted right-center on turret, facing +Z)
  const boomMount = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.72), yellowDarkMat);
  boomMount.position.set(0.38, 0.56, 0.86);
  turret.add(boomMount);

  const boomPivot = new THREE.Group();
  boomPivot.position.set(0.38, 0.68, 0.96);
  turret.add(boomPivot);

  // Main Boom (2 angled sections forming the classic curved excavator boom)
  const boomLower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 2.7), yellowMat);
  boomLower.position.set(0, 0.65, 1.15);
  boomLower.rotation.x = -0.52;
  boomLower.castShadow = true;
  boomPivot.add(boomLower);

  const boomUpper = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 2.3), yellowMat);
  boomUpper.position.set(0, 1.18, 3.15);
  boomUpper.rotation.x = 0.24;
  boomUpper.castShadow = true;
  boomPivot.add(boomUpper);

  // Hydraulic pistons on boom
  for (const px of [-0.28, 0.28]) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.55, 8), darkSteelMat);
    cyl.position.set(px, 0.26, 0.85);
    cyl.rotation.x = Math.PI / 2 - 0.52;
    boomPivot.add(cyl);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.1, 8), chromeMat);
    rod.position.set(px, 0.72, 1.65);
    rod.rotation.x = Math.PI / 2 - 0.52;
    boomPivot.add(rod);
  }

  // Stick (Dipper arm) attached at end of boom
  const stickPivot = new THREE.Group();
  stickPivot.position.set(0, 0.88, 4.18);
  boomPivot.add(stickPivot);

  const stickBeam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.55, 0.36), yellowMat);
  stickBeam.position.set(0, -1.18, 0);
  stickBeam.castShadow = true;
  stickPivot.add(stickBeam);

  const stickCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.35, 8), darkSteelMat);
  stickCyl.position.set(0, -0.58, -0.28);
  stickPivot.add(stickCyl);
  const stickRod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.95, 8), chromeMat);
  stickRod.position.set(0, -1.45, -0.28);
  stickPivot.add(stickRod);

  // Bucket attached at end of stick
  const bucketPivot = new THREE.Group();
  bucketPivot.position.set(0, -2.42, 0);
  stickPivot.add(bucketPivot);

  // Curved steel bucket shell (back + bottom + 2 side cheeks)
  const bBack = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.72, 0.1), darkSteelMat);
  bBack.position.set(0, -0.34, -0.28);
  bBack.castShadow = true;
  bucketPivot.add(bBack);

  const bBot = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.1, 0.82), darkSteelMat);
  bBot.position.set(0, -0.68, 0.1);
  bBot.castShadow = true;
  bucketPivot.add(bBot);

  for (const sx of [-0.51, 0.51]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 0.78), darkSteelMat);
    cheek.position.set(sx, -0.36, 0.08);
    cheek.castShadow = true;
    bucketPivot.add(cheek);
  }

  // 4 steel digging teeth
  for (let i = 0; i < 4; i += 1) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28, 4), yellowDarkMat);
    tooth.rotation.x = Math.PI / 2;
    tooth.position.set(-0.36 + i * 0.24, -0.66, 0.62);
    bucketPivot.add(tooth);
  }

  // Visible dynamic dirt mound inside the bucket!
  const dirtMound = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 1), dirtMat);
  dirtMound.position.set(0, -0.36, 0.14);
  dirtMound.scale.set(1.05, 0.01, 0.9);
  dirtMound.visible = false;
  bucketPivot.add(dirtMound);

  const bucketTip = new THREE.Object3D();
  bucketTip.position.set(0, -0.68, 0.72);
  bucketPivot.add(bucketTip);

  const setPose = (pose: ExcavatorPose) => {
    turret.rotation.y = pose.turretYaw;
    boomPivot.rotation.x = pose.boomAngle;
    stickPivot.rotation.x = pose.stickAngle;
    bucketPivot.rotation.x = pose.bucketAngle;

    const fill = Math.max(0, Math.min(1, pose.bucketFill));
    dirtMound.visible = fill > 0.03;
    if (dirtMound.visible) {
      const s = 0.35 + fill * 0.72;
      dirtMound.scale.set(1.02 * s, 0.72 * s, 0.88 * s);
      dirtMound.position.y = -0.52 + fill * 0.24;
    }

    // Scroll top track lugs with driving motion
    for (let i = 0; i < trackLugsL.length; i += 1) {
      const pL = (((i / trackLugsL.length) + pose.trackPhaseL) % 1 + 1) % 1;
      trackLugsL[i]!.position.z = -1.42 + pL * 2.84;
    }
    for (let i = 0; i < trackLugsR.length; i += 1) {
      const pR = (((i / trackLugsR.length) + pose.trackPhaseR) % 1 + 1) % 1;
      trackLugsR[i]!.position.z = -1.42 + pR * 2.84;
    }
  };

  const setFirstPerson = (is1P: boolean) => {
    // Hide the operator avatar head/body right in front of the 1P cab eye so view is unobstructed
    operatorGroup.visible = !is1P;
  };

  const getBucketTipWorld = (out: THREE.Vector3) => {
    root.updateMatrixWorld(true);
    return bucketTip.getWorldPosition(out);
  };

  const getCabEyeWorld = (out: THREE.Vector3) => {
    root.updateMatrixWorld(true);
    return cabEye.getWorldPosition(out);
  };

  return {
    root,
    turret,
    boomPivot,
    stickPivot,
    bucketPivot,
    bucketTip,
    cabEye,
    dirtMound,
    operatorGroup,
    setPose,
    setFirstPerson,
    getBucketTipWorld,
    getCabEyeWorld,
  };
}
