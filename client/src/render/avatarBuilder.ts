/** 0.197 / 0.200 / 0.202: Expressive stylized Three.js character builder, studio 3/4 portrait renderer & live 3D editor stage. */

import * as THREE from "three";
import {
  AVATAR_HAIR_COLORS,
  AVATAR_PANTS_COLORS,
  AVATAR_SHIRT_COLORS,
  AVATAR_SKINS,
  avatarBackdrop,
  avatarKey,
  renderAvatarPortraitSvg,
  type AvatarConfig,
} from "../ui/avatarConfig.ts";

/** 0.202: Cache version bump so existing profiles immediately render the new expressive studio portraits. */
export const PORTRAIT_CACHE_VERSION = "v4";

function makeMat(color: number, roughness = 0.72, metalness = 0.03): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: false,
  });
}

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  if (sx !== 1 || sy !== 1 || sz !== 1) mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}

/** Joint heights of the articulated rider rig (avatar units, feet at y = 0). */
export const RIDER_JOINTS = {
  hipsY: 0.6,
  spineY: 0.72,
  hipX: 0.125,
  hipY: 0.56,
  shoulderX: 0.255,
  shoulderY: 1.08,
  ankleY: 0.09,
  thigh: 0.24,
  shin: 0.24,
  upperArm: 0.21,
  forearm: 0.21,
} as const;

/** Two-part leg with knee and ankle joint. Returns a foot group that takes the shoe parts. */
function addJointedLeg(
  root: THREE.Group,
  hip: THREE.Group,
  side: -1 | 1,
  bottom: string,
  skinMat: THREE.Material,
  pantsMat: THREE.Material,
): THREE.Group {
  const J = RIDER_JOINTS;
  const bareLeg = bottom === "shorts" || bottom === "skirt";
  const legMat = bareLeg ? skinMat : pantsMat;
  const knee = new THREE.Group();
  knee.position.y = -J.thigh;
  const ankle = new THREE.Group();
  ankle.position.y = -J.shin;
  hip.add(knee);
  knee.add(ankle);
  const r = bareLeg ? 0.07 : 0.088;
  addPart(hip, new THREE.SphereGeometry(bottom === "shorts" ? 0.095 : r * 1.06, 14, 10), bottom === "shorts" ? pantsMat : legMat, 0, 0, 0);
  addPart(hip, new THREE.CylinderGeometry(r, r * 0.94, J.thigh, 14), legMat, 0, -J.thigh * 0.5, 0);
  if (bottom === "shorts") addPart(hip, new THREE.CylinderGeometry(0.095, 0.098, 0.17, 14), pantsMat, 0, -0.085, 0);
  if (bottom === "cargo") addPart(hip, new THREE.BoxGeometry(0.05, 0.12, 0.11), pantsMat, side * 0.085, -0.15, 0);
  addPart(knee, new THREE.SphereGeometry(r * 0.95, 14, 10), legMat, 0, 0, 0);
  addPart(knee, new THREE.CylinderGeometry(r * 0.93, r * 0.86, J.shin, 14), legMat, 0, -J.shin * 0.5, 0);
  if (!bareLeg) addPart(knee, new THREE.CylinderGeometry(0.086, 0.088, 0.045, 14), pantsMat, 0, -J.shin + 0.02, 0);
  // Shoe parts use hip-relative heights; shift them so the ankle joint is the foot origin.
  const foot = new THREE.Group();
  foot.position.y = J.hipY - J.ankleY;
  ankle.add(foot);
  const key = side === -1 ? "left" : "right";
  root.userData[key + "Knee"] = knee;
  root.userData[key + "Ankle"] = ankle;
  return foot;
}

/** Two-part arm with elbow and hand joint. */
function addJointedArm(
  root: THREE.Group,
  shoulder: THREE.Group,
  side: -1 | 1,
  shortSleeve: boolean,
  skinMat: THREE.Material,
  shirtMat: THREE.Material,
  cuffMat: THREE.Material,
): void {
  const J = RIDER_JOINTS;
  const elbow = new THREE.Group();
  elbow.position.y = -J.upperArm;
  const hand = new THREE.Group();
  hand.position.y = -J.forearm;
  shoulder.add(elbow);
  elbow.add(hand);
  const lowMat = shortSleeve ? skinMat : shirtMat;
  addPart(shoulder, new THREE.CylinderGeometry(0.07, 0.064, J.upperArm, 12), shirtMat, 0, -J.upperArm * 0.5, 0);
  addPart(elbow, new THREE.SphereGeometry(shortSleeve ? 0.058 : 0.064, 12, 10), lowMat, 0, 0, 0);
  addPart(elbow, new THREE.CylinderGeometry(shortSleeve ? 0.056 : 0.063, shortSleeve ? 0.05 : 0.056, J.forearm, 12), lowMat, 0, -J.forearm * 0.5, 0);
  if (shortSleeve) addPart(shoulder, new THREE.CylinderGeometry(0.067, 0.067, 0.024, 12), cuffMat, 0, -J.upperArm + 0.03, 0);
  else addPart(elbow, new THREE.CylinderGeometry(0.061, 0.061, 0.036, 12), cuffMat, 0, -J.forearm + 0.035, 0);
  addPart(hand, new THREE.SphereGeometry(0.06, 12, 10), skinMat, 0, -0.02, 0);
  const key = side === -1 ? "left" : "right";
  root.userData[key + "Elbow"] = elbow;
  root.userData[key + "Hand"] = hand;
}

/** Build an expressive, modular stylized resident character rig (height ~1.58m, feet at y = 0). */
export function buildAvatarRig(config: AvatarConfig, options?: { portraitPose?: boolean; articulated?: boolean }): THREE.Group {
  const skinCol = AVATAR_SKINS[config.skin]?.num ?? AVATAR_SKINS[0]!.num;
  const hairCol = AVATAR_HAIR_COLORS[config.hairColor]?.num ?? AVATAR_HAIR_COLORS[0]!.num;
  const shirtCol = AVATAR_SHIRT_COLORS[config.shirtColor]?.num ?? AVATAR_SHIRT_COLORS[0]!.num;
  const pantsCol = AVATAR_PANTS_COLORS[config.pantsColor]?.num ?? AVATAR_PANTS_COLORS[0]!.num;

  const skinMat = makeMat(skinCol, 0.66);
  const innerEarCol = new THREE.Color(skinCol).lerp(new THREE.Color(0xc97460), 0.24).getHex();
  const innerEarMat = makeMat(innerEarCol, 0.74);
  const noseCol = new THREE.Color(skinCol).lerp(new THREE.Color(0xe68b76), 0.16).getHex();
  const noseMat = makeMat(noseCol, 0.66);
  const hairMat = makeMat(hairCol, 0.72);
  const hairShadeCol = new THREE.Color(hairCol).lerp(new THREE.Color(0x16110e), 0.2).getHex();
  const hairShadeMat = makeMat(hairShadeCol, 0.78);
  const browCol = new THREE.Color(hairCol).lerp(new THREE.Color(0x2d2018), 0.28).getHex();
  const browMat = makeMat(browCol, 0.76);
  const shirtMat = makeMat(shirtCol, 0.72);
  const shirtDarkCol = new THREE.Color(shirtCol).lerp(new THREE.Color(0x181c1a), 0.24).getHex();
  const shirtDarkMat = makeMat(shirtDarkCol, 0.76);
  const pantsMat = makeMat(pantsCol, 0.8);
  const shoeMat = makeMat(0x2b2420, 0.8);
  const soleMat = makeMat(0xf0e7d6, 0.76);
  const creamMat = makeMat(0xfaf5e8, 0.62);
  const goldMat = makeMat(0xe8b13d, 0.36, 0.32);
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x221915,
    roughness: 0.18,
    metalness: 0.08,
    flatShading: false,
  });
  const lidCol = new THREE.Color(skinCol).lerp(new THREE.Color(0x523428), 0.32).getHex();
  const lidMat = makeMat(lidCol, 0.7);
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: 0xf28776,
    roughness: 0.85,
    metalness: 0,
    transparent: true,
    opacity: config.expression === "grin" ? 0.42 : 0.33,
    flatShading: false,
  });
  const mouthMat = makeMat(0x9a483b, 0.64);
  const mouthDeepMat = makeMat(0x692922, 0.74);
  const freckleMat = makeMat(0x9d5a3b, 0.8);

  const root = new THREE.Group();
  // Articulated riders (snowboard, wakeboard, surf) get real hip, spine, knee and elbow joints.
  // The offset groups keep every part at the same coordinates as in the plain rig.
  const jointed = options?.articulated === true;
  let hipsParent: THREE.Group = root;
  let bodyParent: THREE.Group = root;
  if (jointed) {
    const hips = new THREE.Group();
    hips.position.y = RIDER_JOINTS.hipsY;
    hipsParent = new THREE.Group();
    hipsParent.position.y = -RIDER_JOINTS.hipsY;
    hips.add(hipsParent);
    root.add(hips);
    const spine = new THREE.Group();
    spine.position.y = RIDER_JOINTS.spineY;
    bodyParent = new THREE.Group();
    bodyParent.position.y = -RIDER_JOINTS.spineY;
    spine.add(bodyParent);
    hipsParent.add(spine);
    root.userData.hips = hips;
    root.userData.spine = spine;
    root.userData.body = bodyParent;
  }

  // Legs & shoes (y: 0..0.62) — wrapped in hip pivots at y = 0.56 so characters can sit cleanly (e.g. chairlift)
  const bare = config.shirtStyle === "dress" ? "skirt" : config.bottomStyle;
  for (const side of [-1, 1] as const) {
    const lx = side * 0.125;
    const hipY = 0.56;
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, hipY, 0);
    hipsParent.add(legPivot);
    if (side === -1) root.userData.leftLeg = legPivot;
    else root.userData.rightLeg = legPivot;
    let foot: THREE.Group = legPivot;
    if (jointed) {
      foot = addJointedLeg(root, legPivot, side, bare, skinMat, pantsMat);
    } else if (bare === "shorts" || bare === "skirt") {
      addPart(legPivot, new THREE.CylinderGeometry(0.072, 0.064, 0.48, 14), skinMat, 0, 0.34 - hipY, 0);
      if (bare === "shorts") addPart(legPivot, new THREE.CylinderGeometry(0.092, 0.09, 0.2, 14), pantsMat, 0, 0.5 - hipY, 0);
    } else {
      addPart(legPivot, new THREE.CylinderGeometry(0.088, 0.08, 0.48, 14), pantsMat, 0, 0.34 - hipY, 0);
      // Trouser cuff
      addPart(legPivot, new THREE.CylinderGeometry(0.085, 0.085, 0.045, 14), pantsMat, 0, 0.12 - hipY, 0);
      if (bare === "cargo") addPart(legPivot, new THREE.BoxGeometry(0.05, 0.13, 0.11), pantsMat, side * 0.09, 0.38 - hipY, 0);
    }
    if (config.shoeStyle === "boots") {
      addPart(foot, new THREE.CylinderGeometry(0.092, 0.092, 0.15, 14), shoeMat, 0, 0.14 - hipY, 0);
      addPart(foot, new THREE.BoxGeometry(0.168, 0.11, 0.26), shoeMat, 0, 0.065 - hipY, 0.038);
      addPart(foot, new THREE.BoxGeometry(0.174, 0.03, 0.27), pantsMat, 0, 0.015 - hipY, 0.038);
    } else if (config.shoeStyle === "sandals") {
      addPart(foot, new THREE.BoxGeometry(0.13, 0.06, 0.21), skinMat, 0, 0.06 - hipY, 0.035);
      addPart(foot, new THREE.BoxGeometry(0.15, 0.035, 0.24), shoeMat, 0, 0.018 - hipY, 0.035);
      addPart(foot, new THREE.BoxGeometry(0.14, 0.018, 0.035), shoeMat, 0, 0.095 - hipY, 0.06);
    } else {
      addPart(foot, new THREE.BoxGeometry(0.15, 0.095, 0.24), shoeMat, 0, 0.06 - hipY, 0.035);
      addPart(foot, new THREE.BoxGeometry(0.156, 0.025, 0.25), soleMat, 0, 0.015 - hipY, 0.035);
    }
  }
  if (bare === "skirt" && config.shirtStyle !== "dress") {
    addPart(hipsParent, new THREE.CylinderGeometry(0.2, 0.29, 0.24, 18), pantsMat, 0, 0.54, 0, 0, 0, 0, 1, 1, 0.72);
  }

  // Pelvis / waistband + belt accent
  addPart(hipsParent, new THREE.BoxGeometry(0.39, 0.14, 0.23), pantsMat, 0, 0.62, 0);
  addPart(hipsParent, new THREE.BoxGeometry(0.405, 0.036, 0.242), shoeMat, 0, 0.68, 0);
  addPart(hipsParent, new THREE.BoxGeometry(0.062, 0.044, 0.03), goldMat, 0, 0.68, 0.118);

  // Torso (y: 0.69..1.16)
  addPart(bodyParent, new THREE.BoxGeometry(0.44, 0.46, 0.25), shirtMat, 0, 0.92, 0);

  // Shirt / Outfit style details
  if (config.shirtStyle === "tee") {
    // Ribbed crew-neck collar ring + subtle chest pocket
    addPart(bodyParent, new THREE.TorusGeometry(0.095, 0.018, 10, 20), shirtDarkMat, 0, 1.148, 0.006, Math.PI * 0.5, 0, 0);
    addPart(bodyParent, new THREE.BoxGeometry(0.085, 0.085, 0.018), shirtDarkMat, 0.11, 0.98, 0.126);
  } else if (config.shirtStyle === "striped") {
    // Crisp maritime/park stripes + cream collar trim
    addPart(bodyParent, new THREE.TorusGeometry(0.095, 0.018, 10, 20), creamMat, 0, 1.148, 0.006, Math.PI * 0.5, 0, 0);
    for (const sy of [0.77, 0.87, 0.97, 1.07]) {
      addPart(bodyParent, new THREE.BoxGeometry(0.448, 0.042, 0.258), creamMat, 0, sy, 0);
    }
  } else if (config.shirtStyle === "polo") {
    // Crisp folded collar + placket + 2 tiny buttons
    addPart(bodyParent, new THREE.BoxGeometry(0.25, 0.068, 0.264), creamMat, 0, 1.132, 0.008);
    addPart(bodyParent, new THREE.BoxGeometry(0.068, 0.16, 0.03), creamMat, 0, 1.045, 0.126);
    addPart(bodyParent, new THREE.SphereGeometry(0.012, 8, 8), shirtDarkMat, 0, 1.08, 0.142);
    addPart(bodyParent, new THREE.SphereGeometry(0.012, 8, 8), shirtDarkMat, 0, 1.02, 0.142);
  } else if (config.shirtStyle === "hoodie") {
    // Kangaroo pocket, cozy back hood, white drawstrings with gold aglets & bottom hem
    addPart(bodyParent, new THREE.BoxGeometry(0.29, 0.14, 0.048), shirtDarkMat, 0, 0.79, 0.132);
    addPart(bodyParent, new THREE.BoxGeometry(0.452, 0.052, 0.262), shirtDarkMat, 0, 0.71, 0);
    addPart(bodyParent, new THREE.SphereGeometry(0.155, 16, 12), shirtMat, 0, 1.155, -0.095, 0, 0, 0, 1.15, 0.68, 0.85);
    addPart(bodyParent, new THREE.TorusGeometry(0.115, 0.026, 10, 20), shirtDarkMat, 0, 1.14, -0.005, Math.PI * 0.48, 0, 0);
    for (const side of [-1, 1] as const) {
      addPart(bodyParent, new THREE.CylinderGeometry(0.009, 0.009, 0.15, 8), creamMat, side * 0.052, 1.045, 0.135);
      addPart(bodyParent, new THREE.CylinderGeometry(0.011, 0.011, 0.022, 8), goldMat, side * 0.052, 0.968, 0.135);
    }
  } else if (config.shirtStyle === "jacket") {
    // Open denim/leather jacket over cream tee, sculpted lapels, collar & brass buttons
    addPart(bodyParent, new THREE.BoxGeometry(0.15, 0.44, 0.258), creamMat, 0, 0.92, 0.008);
    addPart(bodyParent, new THREE.BoxGeometry(0.165, 0.465, 0.268), shirtMat, -0.148, 0.92, 0.008);
    addPart(bodyParent, new THREE.BoxGeometry(0.165, 0.465, 0.268), shirtMat, 0.148, 0.92, 0.008);
    // Collar + lapels
    addPart(bodyParent, new THREE.BoxGeometry(0.24, 0.075, 0.16), shirtDarkMat, 0, 1.155, -0.05);
    addPart(bodyParent, new THREE.BoxGeometry(0.082, 0.16, 0.042), shirtDarkMat, -0.095, 1.075, 0.134, 0, 0, 0.28);
    addPart(bodyParent, new THREE.BoxGeometry(0.082, 0.16, 0.042), shirtDarkMat, 0.095, 1.075, 0.134, 0, 0, -0.28);
    // Chest pockets + brass buttons
    for (const side of [-1, 1] as const) {
      addPart(bodyParent, new THREE.BoxGeometry(0.085, 0.075, 0.02), shirtDarkMat, side * 0.145, 0.95, 0.144);
      addPart(bodyParent, new THREE.SphereGeometry(0.013, 8, 8), goldMat, side * 0.08, 0.87, 0.146);
      addPart(bodyParent, new THREE.SphereGeometry(0.013, 8, 8), goldMat, side * 0.08, 0.78, 0.146);
    }
  } else if (config.shirtStyle === "sweater") {
    addPart(bodyParent, new THREE.CylinderGeometry(0.094, 0.11, 0.07, 16), shirtDarkMat, 0, 1.165, 0);
    addPart(bodyParent, new THREE.BoxGeometry(0.452, 0.06, 0.262), shirtDarkMat, 0, 0.72, 0);
    addPart(bodyParent, new THREE.BoxGeometry(0.448, 0.055, 0.258), creamMat, 0, 0.98, 0);
  } else if (config.shirtStyle === "suit") {
    addPart(bodyParent, new THREE.BoxGeometry(0.13, 0.3, 0.02), creamMat, 0, 1.0, 0.126);
    addPart(bodyParent, new THREE.BoxGeometry(0.042, 0.25, 0.018), shirtDarkMat, 0, 0.99, 0.142);
    for (const side of [-1, 1] as const) addPart(bodyParent, new THREE.BoxGeometry(0.07, 0.24, 0.028), shirtDarkMat, side * 0.085, 1.045, 0.134, 0, 0, side * -0.3);
    for (const y of [0.84, 0.77]) addPart(bodyParent, new THREE.SphereGeometry(0.012, 8, 8), goldMat, 0, y, 0.132);
  } else if (config.shirtStyle === "hivis") {
    const vestMat = makeMat(0xf2b21c, 0.6);
    const stripeMat = makeMat(0xe8eef0, 0.3, 0.3);
    for (const side of [-1, 1] as const) addPart(bodyParent, new THREE.BoxGeometry(0.17, 0.42, 0.272), vestMat, side * 0.14, 0.91, 0);
    for (const y of [0.8, 0.9]) for (const side of [-1, 1] as const) addPart(bodyParent, new THREE.BoxGeometry(0.174, 0.035, 0.278), stripeMat, side * 0.14, y, 0);
  } else if (config.shirtStyle === "dress") {
    addPart(bodyParent, new THREE.CylinderGeometry(0.205, 0.33, 0.4, 20), shirtMat, 0, 0.55, 0, 0, 0, 0, 1, 1, 0.72);
    addPart(bodyParent, new THREE.CylinderGeometry(0.332, 0.336, 0.035, 20), creamMat, 0, 0.36, 0, 0, 0, 0, 1, 1, 0.72);
    addPart(bodyParent, new THREE.BoxGeometry(0.452, 0.045, 0.262), shirtDarkMat, 0, 0.73, 0);
  } else if (config.shirtStyle === "overalls") {
    // Charming dungarees/overalls in pants color over shirt
    addPart(bodyParent, new THREE.TorusGeometry(0.095, 0.016, 10, 20), shirtDarkMat, 0, 1.148, 0.006, Math.PI * 0.5, 0, 0);
    // Front & back bib
    addPart(bodyParent, new THREE.BoxGeometry(0.29, 0.24, 0.035), pantsMat, 0, 0.86, 0.125);
    addPart(bodyParent, new THREE.BoxGeometry(0.29, 0.22, 0.03), pantsMat, 0, 0.85, -0.122);
    // Bib pocket
    addPart(bodyParent, new THREE.BoxGeometry(0.14, 0.095, 0.022), pantsMat, 0, 0.885, 0.146);
    // Shoulder straps + brass buckles
    for (const side of [-1, 1] as const) {
      addPart(bodyParent, new THREE.BoxGeometry(0.062, 0.22, 0.265), pantsMat, side * 0.115, 1.055, 0);
      addPart(bodyParent, new THREE.SphereGeometry(0.018, 10, 8), goldMat, side * 0.115, 0.96, 0.146);
    }
  }

  // Arms + hands (pivoted at shoulders so rides like surfing can animate paddling & balance)
  for (const side of [-1, 1] as const) {
    const sx = side * 0.255;
    const sy = 1.08;
    const armPivot = new THREE.Group();
    armPivot.position.set(sx, sy, 0);
    bodyParent.add(armPivot);
    if (side === -1) root.userData.leftArm = armPivot;
    else root.userData.rightArm = armPivot;

    const ax = side * 0.295 - sx;
    const isShortSleeve =
      config.shirtStyle === "tee" ||
      config.shirtStyle === "striped" ||
      config.shirtStyle === "polo" ||
      config.shirtStyle === "overalls" ||
      config.shirtStyle === "hivis" ||
      config.shirtStyle === "dress";
    addPart(armPivot, new THREE.SphereGeometry(0.088, 14, 12), shirtMat, 0, 0, 0);
    if (jointed) {
      addJointedArm(root, armPivot, side, isShortSleeve, skinMat, shirtMat, config.shirtStyle === "striped" ? creamMat : shirtDarkMat);
      continue;
    }
    if (isShortSleeve) {
      addPart(armPivot, new THREE.CylinderGeometry(0.068, 0.064, 0.16, 12), shirtMat, ax, 1.01 - sy, 0, 0, 0, side * 0.08);
      addPart(armPivot, new THREE.CylinderGeometry(0.067, 0.067, 0.024, 12), config.shirtStyle === "striped" ? creamMat : shirtDarkMat, ax + side * 0.006, 0.935 - sy, 0, 0, 0, side * 0.08);
      addPart(armPivot, new THREE.CylinderGeometry(0.058, 0.052, 0.26, 12), skinMat, side * 0.31 - sx, 0.82 - sy, 0.01, 0, 0, side * 0.06);
    } else {
      addPart(armPivot, new THREE.CylinderGeometry(0.07, 0.058, 0.4, 12), shirtMat, side * 0.305 - sx, 0.89 - sy, 0.01, 0, 0, side * 0.07);
      addPart(armPivot, new THREE.CylinderGeometry(0.062, 0.062, 0.036, 12), shirtDarkMat, side * 0.316 - sx, 0.715 - sy, 0.016, 0, 0, side * 0.07);
    }
    addPart(armPivot, new THREE.SphereGeometry(0.06, 12, 10), skinMat, side * 0.32 - sx, 0.67 - sy, 0.02);
  }

  // Soft neck
  addPart(bodyParent, new THREE.CylinderGeometry(0.076, 0.084, 0.11, 16), skinMat, 0, 1.18, 0);

  // Head group (centered at y = 1.37)
  const head = new THREE.Group();
  head.position.set(0, 1.37, 0);
  root.userData.head = head;
  if (options?.portraitPose) {
    // Lively friendly 3/4 portrait head tilt
    head.rotation.set(0.02, -0.05, -0.038);
  }
  bodyParent.add(head);

  // Smooth, friendly rounded head with gentle cheek contour
  addPart(head, new THREE.SphereGeometry(0.208, 28, 20), skinMat, 0, 0, 0, 0, 0, 0, 0.99, 1.03, 0.96);

  // Soft rounded ears with warm inner ear accent
  for (const side of [-1, 1] as const) {
    addPart(head, new THREE.SphereGeometry(0.044, 14, 12), skinMat, side * 0.198, -0.012, -0.008, 0, 0, 0, 0.64, 0.96, 0.84);
    addPart(head, new THREE.SphereGeometry(0.024, 10, 8), innerEarMat, side * 0.205, -0.012, 0.006, 0, 0, 0, 0.5, 0.85, 0.65);
  }

  // Cute sculpted button nose
  addPart(head, new THREE.SphereGeometry(0.023, 14, 10), noseMat, 0, -0.02, 0.196, 0, 0, 0, 0.94, 0.82, 0.86);

  // Expressive stylized eyes with double catchlight + subtle upper lash lid + expression-tuned brows + rosy cheeks
  for (const side of [-1, 1] as const) {
    const ex = side * 0.068;
    const eyeScaleY = config.expression === "cool" ? 0.96 : 1.15;
    // Riders blink, so each eye gets its own group there
    let eye: THREE.Group = head;
    if (jointed) {
      const lift = new THREE.Group();
      lift.position.y = 0.022;
      eye = new THREE.Group();
      eye.position.y = -0.022;
      lift.add(eye);
      head.add(lift);
      ((root.userData.eyes ??= []) as THREE.Object3D[]).push(lift);
    }
    // Rich dark oval eye
    addPart(eye, new THREE.SphereGeometry(0.0275, 16, 12), eyeMat, ex, 0.022, 0.178, 0, 0, 0, 0.94, eyeScaleY, 0.56);
    // Subtle upper lash/eyelid arc for warmth & definition
    addPart(
      eye,
      new THREE.TorusGeometry(0.028, 0.0045, 8, 16, Math.PI * 0.72),
      lidMat,
      ex,
      0.027 + (config.expression === "cool" ? -0.002 : 0.002),
      0.184,
      0.22,
      0,
      Math.PI * 0.14,
    );
    // Primary upper-right white catchlight
    addPart(eye, new THREE.SphereGeometry(0.0092, 10, 8), catchlightMat, ex + 0.0085, 0.032, 0.194);
    // Secondary lower-left micro sparkle catchlight
    addPart(eye, new THREE.SphereGeometry(0.0046, 8, 8), catchlightMat, ex - 0.0085, 0.013, 0.193);

    // Expression-tuned eyebrow
    let browY = 0.074;
    let browRotZ = side * -0.11;
    if (config.expression === "grin") {
      browY = 0.084;
      browRotZ = side * -0.16;
    } else if (config.expression === "cool") {
      browY = side === 1 ? 0.083 : 0.07;
      browRotZ = side === 1 ? -0.18 : 0.06;
    }
    addPart(head, new THREE.CapsuleGeometry(0.0085, 0.044, 6, 10), browMat, ex, browY, 0.177, 0, side * 0.18, Math.PI * 0.5 + browRotZ);

    // Subtle warm rosy cheek accent
    addPart(head, new THREE.SphereGeometry(0.034, 12, 10), cheekMat, side * 0.105, -0.032, 0.162, 0, side * 0.28, 0, 1.14, 0.62, 0.24);
  }

  // Facial details (freckles, mustache, full beard)
  if (config.facialDetail === "freckles") {
    const spots: [number, number, number][] = [
      [-0.086, -0.022, 0.177],
      [-0.106, -0.032, 0.169],
      [-0.074, -0.036, 0.18],
      [0.086, -0.022, 0.177],
      [0.106, -0.032, 0.169],
      [0.074, -0.036, 0.18],
      [-0.018, -0.014, 0.198],
      [0.016, -0.016, 0.198],
    ];
    for (const [fx, fy, fz] of spots) {
      addPart(head, new THREE.SphereGeometry(0.0056, 8, 6), freckleMat, fx, fy, fz, 0, 0, 0, 1, 1, 0.45);
    }
  } else if (config.facialDetail === "mustache") {
    for (const side of [-1, 1] as const) {
      addPart(head, new THREE.CapsuleGeometry(0.016, 0.036, 6, 10), hairMat, side * 0.028, -0.044, 0.189, 0, side * 0.24, Math.PI * 0.5 + side * 0.28);
    }
  } else if (config.facialDetail === "beard") {
    // Cozy sculpted beard framing jaw & chin while keeping smile clearly visible
    addPart(head, new THREE.SphereGeometry(0.186, 20, 14), hairMat, 0, -0.072, 0.028, 0, 0, 0, 0.98, 0.82, 0.92);
    addPart(head, new THREE.SphereGeometry(0.105, 16, 12), hairMat, 0, -0.145, 0.088, 0, 0, 0, 1.05, 0.78, 0.88);
    for (const side of [-1, 1] as const) {
      addPart(head, new THREE.CapsuleGeometry(0.015, 0.034, 6, 10), hairMat, side * 0.028, -0.042, 0.192, 0, side * 0.24, Math.PI * 0.5 + side * 0.24);
    }
  }

  // Expression-driven mouth (placed slightly forward if bearded so smile reads cleanly)
  const mouthZ = config.facialDetail === "beard" ? 0.196 : 0.185;
  if (config.expression === "grin") {
    // Joyful open smile with bright cream upper teeth peek
    addPart(head, new THREE.SphereGeometry(0.044, 16, 12), mouthDeepMat, 0, -0.072, mouthZ - 0.008, 0.12, 0, 0, 1.15, 0.62, 0.42);
    addPart(head, new THREE.BoxGeometry(0.068, 0.018, 0.018), creamMat, 0, -0.061, mouthZ + 0.004, 0.1, 0, 0);
    addPart(
      head,
      new THREE.TorusGeometry(0.05, 0.009, 10, 20, Math.PI * 0.72),
      mouthMat,
      0,
      -0.046,
      mouthZ,
      0.16,
      0,
      Math.PI + Math.PI * 0.14,
    );
  } else if (config.expression === "cool") {
    // Confident asymmetric smirk
    addPart(
      head,
      new THREE.TorusGeometry(0.046, 0.0085, 10, 20, Math.PI * 0.56),
      mouthMat,
      0.014,
      -0.048,
      mouthZ,
      0.14,
      0.14,
      Math.PI + Math.PI * 0.26,
    );
  } else {
    // Warm friendly smile
    addPart(
      head,
      new THREE.TorusGeometry(0.045, 0.0088, 10, 22, Math.PI * 0.68),
      mouthMat,
      0,
      -0.044,
      mouthZ,
      0.14,
      0,
      Math.PI + Math.PI * 0.16,
    );
  }

  // Sculpted, layered hairstyles with volume & strands
  if (config.hairStyle === "short") {
    addPart(head, new THREE.SphereGeometry(0.215, 22, 16), hairMat, 0, 0.056, -0.022, 0, 0, 0, 1.0, 0.94, 0.98);
    // Textured front strands & sideburns
    addPart(head, new THREE.SphereGeometry(0.112, 16, 12), hairMat, -0.068, 0.148, 0.082, 0, 0, 0.22, 1.18, 0.58, 0.88);
    addPart(head, new THREE.SphereGeometry(0.108, 16, 12), hairMat, 0.072, 0.144, 0.078, 0, 0, -0.18, 1.12, 0.55, 0.86);
    addPart(head, new THREE.CapsuleGeometry(0.024, 0.055, 6, 10), hairShadeMat, -0.188, 0.025, 0.036, 0, 0, 0.08);
    addPart(head, new THREE.CapsuleGeometry(0.024, 0.055, 6, 10), hairShadeMat, 0.188, 0.025, 0.036, 0, 0, -0.08);
  } else if (config.hairStyle === "quiff") {
    // Undercut fade + swept-up voluminous pompadour/quiff
    addPart(head, new THREE.SphereGeometry(0.21, 22, 16), hairShadeMat, 0, 0.052, -0.028, 0, 0, 0, 0.98, 0.92, 0.98);
    addPart(head, new THREE.SphereGeometry(0.132, 18, 14), hairMat, 0.018, 0.205, 0.072, -0.26, 0, -0.16, 1.1, 0.78, 1.24);
    addPart(head, new THREE.SphereGeometry(0.095, 16, 12), hairMat, -0.065, 0.175, 0.055, -0.12, 0, 0.22, 1.0, 0.7, 1.05);
    addPart(head, new THREE.CapsuleGeometry(0.038, 0.09, 6, 10), hairMat, 0.068, 0.188, 0.11, 0.4, 0, -0.35);
  } else if (config.hairStyle === "sidepart") {
    // Classic side-parted hair with sweeping front lock
    addPart(head, new THREE.SphereGeometry(0.216, 22, 16), hairMat, 0, 0.056, -0.022, 0, 0, 0, 1.01, 0.95, 0.99);
    addPart(head, new THREE.SphereGeometry(0.128, 16, 12), hairMat, -0.052, 0.165, 0.088, -0.1, 0, 0.32, 1.28, 0.62, 0.92);
    addPart(head, new THREE.CapsuleGeometry(0.034, 0.11, 6, 12), hairMat, 0.088, 0.132, 0.128, 0.2, 0, -0.82);
    addPart(head, new THREE.SphereGeometry(0.085, 14, 10), hairShadeMat, 0.132, 0.118, 0.045, 0, 0, -0.25, 0.92, 0.66, 0.9);
  } else if (config.hairStyle === "bob") {
    // Layered chin-length bob with soft front bangs
    addPart(head, new THREE.SphereGeometry(0.222, 22, 16), hairMat, 0, 0.054, -0.022, 0, 0, 0, 1.03, 0.96, 1.0);
    addPart(head, new THREE.CapsuleGeometry(0.064, 0.175, 8, 14), hairMat, -0.182, -0.042, -0.008, 0, 0, 0.1);
    addPart(head, new THREE.CapsuleGeometry(0.064, 0.175, 8, 14), hairMat, 0.182, -0.042, -0.008, 0, 0, -0.1);
    addPart(head, new THREE.SphereGeometry(0.196, 18, 14), hairShadeMat, 0, -0.048, -0.1, 0, 0, 0, 1.04, 0.94, 0.68);
    // Soft feathered bangs
    addPart(head, new THREE.SphereGeometry(0.115, 16, 12), hairMat, -0.055, 0.135, 0.105, 0.15, 0, 0.14, 1.08, 0.48, 0.78);
    addPart(head, new THREE.SphereGeometry(0.112, 16, 12), hairMat, 0.055, 0.135, 0.105, 0.15, 0, -0.14, 1.08, 0.48, 0.78);
  } else if (config.hairStyle === "ponytail") {
    // Sleek crown + colorful hairband + full bouncy ponytail
    addPart(head, new THREE.SphereGeometry(0.215, 22, 16), hairMat, 0, 0.056, -0.022, 0, 0, 0, 1.0, 0.95, 0.98);
    addPart(head, new THREE.SphereGeometry(0.095, 14, 10), hairMat, -0.072, 0.132, 0.088, 0, 0, 0.25, 1.08, 0.52, 0.8);
    // Hairband
    addPart(head, new THREE.TorusGeometry(0.046, 0.015, 10, 18), shirtMat, 0, 0.12, -0.21, Math.PI * 0.42, 0, 0);
    // Cascading ponytail
    addPart(head, new THREE.SphereGeometry(0.086, 16, 12), hairMat, 0, 0.09, -0.265, 0, 0, 0, 0.92, 1.15, 0.96);
    addPart(head, new THREE.CapsuleGeometry(0.056, 0.14, 8, 12), hairMat, 0, -0.04, -0.275, 0.18, 0, 0);
  } else if (config.hairStyle === "pigtails") {
    // Playful twin pigtails with bright hair ties
    addPart(head, new THREE.SphereGeometry(0.216, 22, 16), hairMat, 0, 0.056, -0.02, 0, 0, 0, 1.01, 0.95, 0.98);
    addPart(head, new THREE.SphereGeometry(0.105, 14, 10), hairMat, -0.052, 0.138, 0.096, 0, 0, 0.18, 1.05, 0.48, 0.8);
    addPart(head, new THREE.SphereGeometry(0.105, 14, 10), hairMat, 0.052, 0.138, 0.096, 0, 0, -0.18, 1.05, 0.48, 0.8);
    for (const side of [-1, 1] as const) {
      addPart(head, new THREE.TorusGeometry(0.036, 0.014, 10, 16), shirtMat, side * 0.215, 0.068, -0.03, 0, Math.PI * 0.45, 0);
      addPart(head, new THREE.CapsuleGeometry(0.058, 0.125, 8, 12), hairMat, side * 0.255, -0.035, -0.04, 0, 0, side * -0.16);
    }
  } else if (config.hairStyle === "bun") {
    // Sleek swept crown + high bun + hairband + soft side wisps
    addPart(head, new THREE.SphereGeometry(0.215, 22, 16), hairMat, 0, 0.055, -0.022, 0, 0, 0, 1.0, 0.95, 0.98);
    addPart(head, new THREE.TorusGeometry(0.066, 0.016, 10, 18), shirtMat, 0, 0.225, -0.055, Math.PI * 0.5, 0, 0);
    addPart(head, new THREE.SphereGeometry(0.098, 18, 14), hairMat, 0, 0.278, -0.06, 0, 0, 0, 1.06, 0.92, 1.02);
    for (const side of [-1, 1] as const) {
      addPart(head, new THREE.CapsuleGeometry(0.018, 0.065, 6, 8), hairMat, side * 0.165, 0.055, 0.095, 0, 0, side * -0.22);
    }
  } else if (config.hairStyle === "curly") {
    // Rich multi-layered curly mop-top
    const puffs: [number, number, number, number][] = [
      [0, 0.195, 0.048, 0.115],
      [-0.118, 0.172, 0.036, 0.106],
      [0.118, 0.172, 0.036, 0.106],
      [-0.06, 0.158, 0.112, 0.082],
      [0.062, 0.156, 0.11, 0.08],
      [-0.186, 0.072, -0.015, 0.098],
      [0.186, 0.072, -0.015, 0.098],
      [-0.175, -0.01, -0.055, 0.082],
      [0.175, -0.01, -0.055, 0.082],
      [0, 0.145, -0.118, 0.124],
      [-0.122, 0.072, -0.138, 0.104],
      [0.122, 0.072, -0.138, 0.104],
    ];
    const wearingHat = config.accessory === "cap" || config.accessory === "beanie" || config.accessory === "sunhat";
    for (const [px, py, pz, r] of puffs) {
      if (wearingHat && py > 0.13) continue;
      addPart(head, new THREE.SphereGeometry(r, 14, 12), hairMat, px, py, pz);
    }
  }

  if (config.hairStyle === "long" || config.hairStyle === "braid") {
    addPart(head, new THREE.SphereGeometry(0.22, 22, 16), hairMat, 0, 0.056, -0.022, 0, 0, 0, 1.02, 0.96, 1.0);
    addPart(head, new THREE.SphereGeometry(0.115, 16, 12), hairMat, -0.055, 0.14, 0.1, 0.15, 0, 0.2, 1.1, 0.48, 0.8);
    if (config.hairStyle === "long") {
      addPart(head, new THREE.BoxGeometry(0.36, 0.34, 0.1), hairMat, 0, -0.13, -0.15);
      for (const side of [-1, 1] as const) addPart(head, new THREE.CapsuleGeometry(0.055, 0.25, 8, 12), hairMat, side * 0.19, -0.09, -0.035, 0, 0, side * 0.05);
    } else {
      for (let i = 0; i < 5; i += 1) addPart(head, new THREE.SphereGeometry(0.068 - i * 0.007, 12, 10), i % 2 ? hairShadeMat : hairMat, (i % 2 ? 0.014 : -0.014), -0.03 - i * 0.082, -0.22 - i * 0.008);
      addPart(head, new THREE.TorusGeometry(0.032, 0.014, 8, 14), shirtMat, 0, -0.42, -0.255, Math.PI * 0.5, 0, 0);
    }
  } else if (config.hairStyle === "afro" && ["cap", "beanie", "sunhat", "tophat", "crown"].includes(config.accessory)) {
    // Unter Hüten nur das Haar an den Seiten, sonst verschwindet der Hut im Afro.
    addPart(head, new THREE.SphereGeometry(0.215, 22, 16), hairMat, 0, 0.035, -0.03);
    for (const side of [-1, 1] as const) addPart(head, new THREE.SphereGeometry(0.1, 12, 10), hairMat, side * 0.2, 0.02, -0.06);
  } else if (config.hairStyle === "afro") {
    addPart(head, new THREE.SphereGeometry(0.29, 22, 16), hairMat, 0, 0.11, -0.075, 0, 0, 0, 1.05, 0.95, 0.95);
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      addPart(head, new THREE.SphereGeometry(0.085, 10, 8), hairMat, Math.cos(a) * 0.22, 0.2 + Math.sin(a * 2) * 0.03, -0.075 + Math.sin(a) * 0.17);
    }
  } else if (config.hairStyle === "mohawk") {
    addPart(head, new THREE.SphereGeometry(0.212, 22, 16), hairShadeMat, 0, 0.035, -0.02, 0, 0, 0, 0.99, 0.94, 0.98);
    for (let i = 0; i < 6; i += 1) {
      const a = -0.55 + i * 0.42;
      addPart(head, new THREE.ConeGeometry(0.048, 0.16, 8), hairMat, 0, Math.cos(a) * 0.245, -Math.sin(a) * 0.22, -a, 0, 0);
    }
  } else if (config.hairStyle === "buzz") {
    addPart(head, new THREE.SphereGeometry(0.213, 22, 16), hairShadeMat, 0, 0.038, -0.018, 0, 0, 0, 1.0, 0.95, 0.99);
  }

  // Modular accessories
  if (config.accessory === "cap") {
    // Sporty baseball cap with curved visor, top button & gold park badge
    addPart(head, new THREE.SphereGeometry(0.22, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), shirtMat, 0, 0.095, -0.005, -0.08, 0, 0);
    addPart(head, new THREE.CylinderGeometry(0.214, 0.218, 0.045, 20), shirtDarkMat, 0, 0.108, -0.002);
    addPart(head, new THREE.BoxGeometry(0.31, 0.024, 0.19), shirtDarkMat, 0, 0.098, 0.158, 0.12, 0, 0);
    addPart(head, new THREE.SphereGeometry(0.026, 10, 8), goldMat, 0, 0.308, -0.015);
    addPart(head, new THREE.CircleGeometry(0.036, 14), goldMat, 0, 0.17, 0.208, -0.22, 0, 0);
  } else if (config.accessory === "beanie") {
    // Cozy knitted beanie with ribbed folded cuff & cream pom-pom
    addPart(head, new THREE.SphereGeometry(0.222, 22, 16), shirtMat, 0, 0.11, -0.015, -0.08, 0, 0, 1.0, 0.92, 1.0);
    addPart(head, new THREE.TorusGeometry(0.206, 0.038, 12, 24), shirtDarkMat, 0, 0.105, -0.008, Math.PI * 0.47, 0, 0);
    addPart(head, new THREE.SphereGeometry(0.062, 14, 12), creamMat, 0, 0.318, -0.048);
  } else if (config.accessory === "sunhat") {
    const strawMat = makeMat(0xecd494, 0.8);
    addPart(head, new THREE.CylinderGeometry(0.355, 0.378, 0.028, 24), strawMat, 0, 0.132, 0, -0.04, 0, 0);
    addPart(head, new THREE.CylinderGeometry(0.182, 0.214, 0.138, 20), strawMat, 0, 0.208, 0, -0.04, 0, 0);
    addPart(head, new THREE.CylinderGeometry(0.215, 0.218, 0.042, 20), shirtMat, 0, 0.156, 0, -0.04, 0, 0);
  } else if (config.accessory === "glasses") {
    // Stylish round glasses with temples & subtle tint
    const frameMat = makeMat(0x2a2622, 0.32, 0.15);
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xdcf2ff,
      roughness: 0.12,
      metalness: 0.08,
      transparent: true,
      opacity: 0.24,
    });
    for (const side of [-1, 1] as const) {
      addPart(head, new THREE.TorusGeometry(0.048, 0.0085, 10, 24), frameMat, side * 0.07, 0.022, 0.205);
      addPart(head, new THREE.CircleGeometry(0.043, 18), lensMat, side * 0.07, 0.022, 0.204);
      // Side temple arm to ear
      addPart(head, new THREE.BoxGeometry(0.01, 0.012, 0.19), frameMat, side * 0.122, 0.024, 0.11, 0, side * -0.34, 0);
    }
    addPart(head, new THREE.BoxGeometry(0.044, 0.011, 0.014), frameMat, 0, 0.028, 0.206);
  } else if (config.accessory === "sunglasses") {
    // Cool classic shades with dark glossy lenses & gold bridge
    const frameMat = makeMat(0x1f2220, 0.24, 0.18);
    const darkLensMat = new THREE.MeshStandardMaterial({
      color: 0x1a2622,
      roughness: 0.1,
      metalness: 0.35,
    });
    for (const side of [-1, 1] as const) {
      addPart(head, new THREE.BoxGeometry(0.096, 0.068, 0.018), frameMat, side * 0.072, 0.022, 0.205);
      addPart(head, new THREE.BoxGeometry(0.082, 0.054, 0.02), darkLensMat, side * 0.072, 0.022, 0.207);
      // Crisp specular highlight bar
      addPart(head, new THREE.BoxGeometry(0.028, 0.008, 0.005), catchlightMat, side * 0.072 - 0.018, 0.036, 0.219, 0, 0, 0.35);
      // Temple arm
      addPart(head, new THREE.BoxGeometry(0.012, 0.014, 0.195), frameMat, side * 0.125, 0.025, 0.11, 0, side * -0.32, 0);
    }
    addPart(head, new THREE.BoxGeometry(0.056, 0.012, 0.015), goldMat, 0, 0.034, 0.208);
  } else if (config.accessory === "scarf") {
    const scarfMat = makeMat(0xd64527, 0.78);
    const scarfStripeMat = makeMat(0xf4e8cf, 0.78);
    addPart(bodyParent, new THREE.TorusGeometry(0.115, 0.042, 12, 22), scarfMat, 0, 1.155, 0.008, Math.PI * 0.48, 0, 0);
    addPart(bodyParent, new THREE.BoxGeometry(0.092, 0.22, 0.046), scarfMat, 0.082, 1.03, 0.138, 0, 0, -0.14);
    addPart(bodyParent, new THREE.BoxGeometry(0.094, 0.028, 0.048), scarfStripeMat, 0.095, 0.96, 0.14, 0, 0, -0.14);
  } else if (config.accessory === "headphones") {
    const shell = makeMat(0x2a2e30, 0.4, 0.2);
    addPart(head, new THREE.TorusGeometry(0.232, 0.017, 10, 24, Math.PI), shell, 0, 0.02, -0.02);
    for (const side of [-1, 1] as const) {
      addPart(head, new THREE.CylinderGeometry(0.072, 0.072, 0.055, 16), shell, side * 0.228, 0.0, -0.015, 0, 0, Math.PI * 0.5);
      addPart(head, new THREE.CylinderGeometry(0.046, 0.046, 0.066, 14), shirtMat, side * 0.232, 0.0, -0.015, 0, 0, Math.PI * 0.5);
    }
  } else if (config.accessory === "backpack") {
    const bag = makeMat(0x8a5a34, 0.8);
    addPart(bodyParent, new THREE.BoxGeometry(0.32, 0.36, 0.15), bag, 0, 0.93, -0.2);
    addPart(bodyParent, new THREE.BoxGeometry(0.24, 0.14, 0.05), shirtDarkMat, 0, 0.85, -0.29);
    for (const side of [-1, 1] as const) addPart(bodyParent, new THREE.BoxGeometry(0.048, 0.42, 0.28), bag, side * 0.15, 0.97, 0);
  } else if (config.accessory === "tophat") {
    const felt = makeMat(0x25242a, 0.55);
    addPart(head, new THREE.CylinderGeometry(0.28, 0.28, 0.025, 24), felt, 0, 0.165, -0.01);
    addPart(head, new THREE.CylinderGeometry(0.175, 0.165, 0.27, 22), felt, 0, 0.31, -0.01);
    addPart(head, new THREE.CylinderGeometry(0.17, 0.17, 0.05, 22), shirtMat, 0, 0.2, -0.01);
  } else if (config.accessory === "crown") {
    addPart(head, new THREE.CylinderGeometry(0.15, 0.14, 0.07, 18), goldMat, 0, 0.24, -0.01);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      addPart(head, new THREE.ConeGeometry(0.036, 0.1, 6), goldMat, Math.sin(a) * 0.135, 0.32, -0.01 + Math.cos(a) * 0.135);
    }
    addPart(head, new THREE.SphereGeometry(0.022, 8, 8), makeMat(0xc0283a, 0.2), 0, 0.245, 0.142);
  } else if (config.accessory === "flower") {
    const petal = makeMat(0xf2a0b8, 0.6);
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      addPart(head, new THREE.SphereGeometry(0.034, 10, 8), petal, 0.19 + Math.cos(a) * 0.012, 0.13 + Math.sin(a) * 0.045, 0.07 + Math.cos(a) * 0.04);
    }
    addPart(head, new THREE.SphereGeometry(0.026, 10, 8), goldMat, 0.212, 0.13, 0.072);
  }

  // Statur und Größe liegen auf einer inneren Gruppe: Aufrufer skalieren die äußere selbst.
  const figure = new THREE.Group();
  figure.add(...root.children);
  if (!options?.portraitPose) {
    const wide = config.build === "slim" ? 0.9 : config.build === "sturdy" ? 1.16 : 1;
    const tall = config.height === "small" ? 0.92 : config.height === "tall" ? 1.07 : 1;
    figure.scale.set(wide * tall, tall, wide * tall);
  }
  const outer = new THREE.Group();
  outer.add(figure);
  // Joints were only stored on the inner group, so callers never found them (stiff surfers, standing lift guests).
  Object.assign(outer.userData, root.userData);
  return outer;
}

function disposeObjectTree(obj: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  obj.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      if (node.geometry) geos.add(node.geometry);
      const m = node.material;
      if (Array.isArray(m)) m.forEach((item) => mats.add(item));
      else if (m) mats.add(m);
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

// --- Cached 3D studio close-up portrait renderer ---
const PORTRAIT_SIZE = 200;
const portraitCache = new Map<string, string>();
let portraitRenderer: THREE.WebGLRenderer | null = null;
let portraitUnavailable = false;
let portraitScene: THREE.Scene | null = null;
let portraitCamera: THREE.PerspectiveCamera | null = null;
let portraitCompositeCanvas: HTMLCanvasElement | null = null;

function ensurePortraitRig(): boolean {
  if (portraitUnavailable) return false;
  if (portraitRenderer && portraitScene && portraitCamera && portraitCompositeCanvas) return true;
  if (typeof document === "undefined") {
    portraitUnavailable = true;
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = PORTRAIT_SIZE;
    canvas.height = PORTRAIT_SIZE;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(PORTRAIT_SIZE, PORTRAIT_SIZE, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    // 0.202: Soft 3-point studio lighting (warm daylight key + cream fill + marquee-gold rim)
    const hemi = new THREE.HemisphereLight(0xfffbf2, 0x869e8d, 1.72);
    const key = new THREE.DirectionalLight(0xfff7e8, 1.32);
    key.position.set(1.35, 1.85, 3.0);
    const fill = new THREE.DirectionalLight(0xfbe9cf, 0.62);
    fill.position.set(-1.8, 0.9, 2.3);
    const rim = new THREE.DirectionalLight(0xf7c966, 0.72);
    rim.position.set(-1.45, 1.95, -2.0);
    scene.add(hemi, key, fill, rim);

    const camera = new THREE.PerspectiveCamera(29, 1, 0.1, 10);
    // Warm head & shoulders studio close-up
    camera.position.set(0.08, 1.37, 1.18);
    camera.lookAt(0, 1.31, 0);

    const comp = document.createElement("canvas");
    comp.width = PORTRAIT_SIZE;
    comp.height = PORTRAIT_SIZE;

    portraitRenderer = renderer;
    portraitScene = scene;
    portraitCamera = camera;
    portraitCompositeCanvas = comp;
    return true;
  } catch {
    portraitUnavailable = true;
    return false;
  }
}

/** Render & cache a crisp 3/4 studio close-up portrait of the avatar (WebGL 3D composited on Parkschild backdrop, SVG fallback). */
export function renderAvatarPortrait(config: AvatarConfig): string {
  const key = `${PORTRAIT_CACHE_VERSION}:${avatarKey(config)}`;
  const cached = portraitCache.get(key);
  if (cached) return cached;

  let dataUrl: string;
  if (ensurePortraitRig() && portraitRenderer && portraitScene && portraitCamera && portraitCompositeCanvas) {
    const rig = buildAvatarRig(config, { portraitPose: true });
    // Dynamic 3/4 hero angle (~13 deg) instead of stiff frontal passport pose
    rig.rotation.y = 0.22;
    portraitScene.add(rig);
    portraitRenderer.render(portraitScene, portraitCamera);

    const ctx = portraitCompositeCanvas.getContext("2d");
    if (ctx) {
      const bg = avatarBackdrop(config);
      ctx.clearRect(0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);
      const grad = ctx.createRadialGradient(
        PORTRAIT_SIZE * 0.46,
        PORTRAIT_SIZE * 0.36,
        PORTRAIT_SIZE * 0.06,
        PORTRAIT_SIZE * 0.5,
        PORTRAIT_SIZE * 0.5,
        PORTRAIT_SIZE * 0.72,
      );
      grad.addColorStop(0, bg.glowHex);
      grad.addColorStop(0.55, bg.hex);
      grad.addColorStop(1, bg.edgeHex);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);
      ctx.drawImage(portraitRenderer.domElement, 0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);
      dataUrl = portraitCompositeCanvas.toDataURL("image/png");
    } else {
      dataUrl = portraitRenderer.domElement.toDataURL("image/png");
    }

    portraitScene.remove(rig);
    disposeObjectTree(rig);
  } else {
    dataUrl = renderAvatarPortraitSvg(config);
  }

  portraitCache.set(key, dataUrl);
  return dataUrl;
}

/** Live interactive 3D preview canvas inside the Character Editor. */
export class AvatarPreviewStage {
  private readonly host: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer | null;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly turntable = new THREE.Group();
  private rig: THREE.Group | null = null;
  private fallbackImg: HTMLImageElement | null = null;
  private raf = 0;
  private yaw = 0.24;
  private dragging = false;
  private lastX = 0;
  private disposed = false;

  constructor(host: HTMLElement, initial: AvatarConfig) {
    this.host = host;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(avatarBackdrop(initial).num);
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
    this.camera.position.set(0, 1.06, 3.05);
    this.camera.lookAt(0, 0.88, 0);

    const hemi = new THREE.HemisphereLight(0xfffbf2, 0x768f7e, 1.72);
    const key = new THREE.DirectionalLight(0xfff7e8, 1.28);
    key.position.set(1.6, 2.6, 3.2);
    const fill = new THREE.DirectionalLight(0xfbe9cf, 0.6);
    fill.position.set(-1.8, 1.2, 2.4);
    const rim = new THREE.DirectionalLight(0xf7c966, 0.62);
    rim.position.set(-2.0, 2.1, -1.8);
    this.scene.add(hemi, key, fill, rim);

    // Subtle Parkschild wooden/stone pedestal under feet
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.62, 0.08, 22),
      makeMat(0x2d4b3a, 0.86),
    );
    ped.position.y = -0.04;
    const pedRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 0.02, 22),
      makeMat(0xe2be74, 0.65),
    );
    pedRing.position.y = -0.005;
    this.turntable.add(ped, pedRing);
    this.scene.add(this.turntable);

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.14;
      renderer.domElement.className = "av-stage-canvas";
      host.replaceChildren(renderer.domElement);
    } catch {
      const img = document.createElement("img");
      img.className = "av-stage-fallback";
      img.alt = "Charakter-Vorschau";
      this.fallbackImg = img;
      host.replaceChildren(img);
    }
    this.renderer = renderer;

    this.setConfig(initial);
    this.resize();

    host.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);

    if (this.renderer) {
      const tick = () => {
        if (this.disposed) return;
        if (!this.dragging) this.yaw += 0.006;
        this.turntable.rotation.y = this.yaw;
        this.renderer?.render(this.scene, this.camera);
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    }
  }

  private readonly onDown = (ev: PointerEvent) => {
    this.dragging = true;
    this.lastX = ev.clientX;
  };

  private readonly onMove = (ev: PointerEvent) => {
    if (!this.dragging) return;
    const dx = ev.clientX - this.lastX;
    this.lastX = ev.clientX;
    this.yaw += dx * 0.014;
  };

  private readonly onUp = () => {
    this.dragging = false;
  };

  setConfig(config: AvatarConfig): void {
    if (this.rig) {
      this.turntable.remove(this.rig);
      disposeObjectTree(this.rig);
      this.rig = null;
    }
    if (this.renderer) {
      this.scene.background = new THREE.Color(avatarBackdrop(config).num);
      this.rig = buildAvatarRig(config);
      this.turntable.add(this.rig);
      this.renderer.render(this.scene, this.camera);
    } else if (this.fallbackImg) {
      this.fallbackImg.src = renderAvatarPortraitSvg(config);
    }
  }

  resize(): void {
    if (!this.renderer) return;
    const rect = this.host.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width));
    const h = Math.max(120, Math.round(rect.height));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.disposed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.host.removeEventListener("pointerdown", this.onDown);
    window.removeEventListener("pointermove", this.onMove);
    window.removeEventListener("pointerup", this.onUp);
    if (this.rig) {
      this.turntable.remove(this.rig);
      disposeObjectTree(this.rig);
      this.rig = null;
    }
    this.renderer?.dispose();
  }
}
