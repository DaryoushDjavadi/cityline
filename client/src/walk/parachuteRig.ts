/**
 * 0.201: Shared 3D Parachute Rig for Plane & Balloon skydives.
 * Shows colorful Parkschild-striped canopy, suspension lines/risers, AND both articulated
 * hands gripping the steering toggles in First-Person, plus an elaborated character in
 * parachute harness for Third-Person exterior view.
 */
import * as THREE from "three";
import { ballPart as ball, box, compose, cylPart as cyl, type Part } from "../render/models.ts";
import { staffFigureParts } from "../render/staffFigure.ts";

export interface ParachuteRigHandle {
  root: THREE.Group;
  fpGroup: THREE.Group;
  tpGroup: THREE.Group;
  leftHandGroup: THREE.Group;
  rightHandGroup: THREE.Group;
  setMode: (mode: "first" | "third") => void;
  animate: (steerX: number, timeSec: number) => void;
  dispose: () => void;
}

const CANOPY_PALETTE = [0xd84b36, 0xf6edd8, 0xe8b038, 0xf6edd8, 0x286949, 0xf6edd8, 0xd84b36, 0xf6edd8, 0xe8b038];

function buildCanopyAndLinesParts(yBase: number, zOffset: number, radius: number, handY: number, handZ: number): Part[] {
  const parts: Part[] = [];
  const lineCol = 0x2b221a;
  const riserCol = 0x1d2b24;
  const segs = CANOPY_PALETTE.length;

  for (let i = 0; i < segs; i += 1) {
    const u = (i / (segs - 1)) * 2 - 1;
    const ang = u * 0.92;
    const cx = Math.sin(ang) * radius;
    const cy = yBase + Math.cos(ang) * (radius * 0.62);
    parts.push({
      shape: "box",
      x: cx,
      y: cy,
      z: zOffset,
      sx: (radius * 0.27),
      sy: 0.14,
      sz: radius * 0.62,
      color: CANOPY_PALETTE[i]!,
      rz: -ang * 0.85,
    });
  }

  // Suspension lines from canopy ribs down to left/right risers above the hands
  const anchors: [number, number][] = [
    [-radius * 0.78, zOffset - radius * 0.24],
    [-radius * 0.78, zOffset + radius * 0.22],
    [-radius * 0.36, zOffset - radius * 0.26],
    [-radius * 0.36, zOffset + radius * 0.24],
    [radius * 0.36, zOffset - radius * 0.26],
    [radius * 0.36, zOffset + radius * 0.24],
    [radius * 0.78, zOffset - radius * 0.24],
    [radius * 0.78, zOffset + radius * 0.22],
  ];
  for (const [ax, az] of anchors) {
    const bx = ax < 0 ? -0.36 : 0.36;
    const bz = handZ;
    const ratio = Math.max(-0.95, Math.min(0.95, ax / radius));
    const topY = yBase + Math.cos(Math.asin(ratio)) * (radius * 0.62) - 0.05;
    const botY = handY + 0.12;
    const dx = ax - bx;
    const dy = topY - botY;
    const dz = az - bz;
    const len = Math.hypot(dx, dy, dz);
    const rx = Math.atan2(dz, dy);
    const rz = -Math.atan2(dx, dy);
    parts.push({
      shape: "cyl",
      x: (ax + bx) * 0.5,
      y: (topY + botY) * 0.5,
      z: (az + bz) * 0.5,
      sx: 0.014,
      sy: len,
      sz: 0.014,
      color: lineCol,
      rx,
      rz,
    });
  }

  // Thick shoulder risers connecting harness to suspension line junction
  for (const side of [-1, 1] as const) {
    parts.push(
      box(side * 0.36, handY + 0.08, handZ + 0.04, 0.045, 0.28, 0.03, riserCol),
    );
  }
  return parts;
}

function buildHandToggleParts(side: -1 | 1): Part[] {
  const skin = 0xe9cfa6;
  const sleeve = 0x265446;
  const cuff = 0xf3e9d2;
  const toggleCol = 0xe2452b;
  const strapCol = 0xf2b33d;
  return [
    // Forearm angling in from lower side
    cyl(side * 0.16, -0.22, 0.16, 0.052, 0.42, sleeve, { rx: 0.65, rz: side * 0.42 }),
    cyl(side * 0.05, -0.07, 0.05, 0.056, 0.05, cuff, { rx: 0.65, rz: side * 0.42 }),
    // Palm & fingers wrapped around steering toggle
    ball(0, 0, 0, 0.058, skin),
    box(0, 0.015, -0.035, 0.082, 0.055, 0.052, skin),
    ball(-side * 0.046, 0.025, -0.01, 0.024, skin),
    // Steering toggle handle & gold brake loop
    box(0, -0.02, -0.05, 0.14, 0.036, 0.036, toggleCol),
    box(0, 0.055, -0.045, 0.022, 0.11, 0.02, strapCol),
    // Brake line continuing upward from toggle toward canopy
    cyl(side * 0.08, 0.72, -0.09, 0.01, 1.32, 0x2b221a, { rz: -side * 0.12 }),
  ];
}

export function createParachuteRig(): ParachuteRigHandle {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.7,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const disposables: THREE.BufferGeometry[] = [];
  const track = (geo: THREE.BufferGeometry) => {
    disposables.push(geo);
    return geo;
  };

  const root = new THREE.Group();

  // --- First-Person group (camera sits at 0, 0, 0 looking along -Z) ---
  // Position canopy slightly forward (z = -0.85) & overhead (y = 0.75..2.1) so its colorful
  // front rim & lines are unmistakably visible in First-Person even when looking slightly down!
  const fpGroup = new THREE.Group();
  const fpCanopyGeo = track(compose(buildCanopyAndLinesParts(0.55, -0.95, 2.35, -0.18, -0.52)));
  fpGroup.add(new THREE.Mesh(fpCanopyGeo, mat));

  const leftHandGroup = new THREE.Group();
  leftHandGroup.position.set(-0.35, -0.22, -0.54);
  leftHandGroup.add(new THREE.Mesh(track(compose(buildHandToggleParts(-1))), mat));

  const rightHandGroup = new THREE.Group();
  rightHandGroup.position.set(0.35, -0.22, -0.54);
  rightHandGroup.add(new THREE.Mesh(track(compose(buildHandToggleParts(1))), mat));

  fpGroup.add(leftHandGroup, rightHandGroup);
  root.add(fpGroup);

  // --- Third-Person group (full elaborated skydiver character hanging under canopy) ---
  const tpGroup = new THREE.Group();
  const tpCanopyGeo = track(compose(buildCanopyAndLinesParts(1.35, 0, 2.95, 0.32, 0)));
  tpGroup.add(new THREE.Mesh(tpCanopyGeo, mat));

  // Elaborated character model from staffFigureParts (matching visitor/resident proportions!)
  const diverParts = staffFigureParts({
    trousers: 0x26394d,
    shirt: 0x265446,
    skin: 0xe9cfa6,
    hair: 0x4a3426,
    hat: { kind: "helmet", color: 0xe2452b },
    skipArms: true,
    extra: [
      // Parachute backpack & chest harness straps
      box(0, 1.06, -0.14, 0.28, 0.38, 0.14, 0x1b2c24),
      box(-0.085, 1.08, 0.095, 0.04, 0.38, 0.025, 0xf2b33d),
      box(0.085, 1.08, 0.095, 0.04, 0.38, 0.025, 0xf2b33d),
      box(0, 1.02, 0.098, 0.24, 0.045, 0.028, 0x1b2c24),
      // Raised arms gripping the overhead steering toggles
      cyl(-0.24, 1.44, 0.02, 0.042, 0.44, 0x265446, { rz: 0.38 }),
      cyl(0.24, 1.44, 0.02, 0.042, 0.44, 0x265446, { rz: -0.38 }),
      ball(-0.33, 1.64, 0.03, 0.044, 0xe9cfa6),
      ball(0.33, 1.64, 0.03, 0.044, 0xe9cfa6),
      box(-0.33, 1.66, 0.03, 0.11, 0.032, 0.032, 0xe2452b),
      box(0.33, 1.66, 0.03, 0.11, 0.032, 0.032, 0xe2452b),
    ],
  });
  const diverMesh = new THREE.Mesh(track(compose(diverParts)), mat);
  diverMesh.position.set(0, -1.35, 0);
  diverMesh.rotation.y = Math.PI; // face along -Z forward direction
  tpGroup.add(diverMesh);
  tpGroup.visible = false;
  root.add(tpGroup);

  return {
    root,
    fpGroup,
    tpGroup,
    leftHandGroup,
    rightHandGroup,
    setMode: (mode) => {
      fpGroup.visible = mode === "first";
      tpGroup.visible = mode === "third";
    },
    animate: (steerX, timeSec) => {
      const bob = Math.sin(timeSec * 2.6) * 0.015;
      const pullL = Math.max(0, -steerX) * 0.11;
      const pullR = Math.max(0, steerX) * 0.11;
      leftHandGroup.position.y = -0.22 - pullL + bob;
      rightHandGroup.position.y = -0.22 - pullR - bob;
      leftHandGroup.rotation.z = -pullL * 0.9;
      rightHandGroup.rotation.z = pullR * 0.9;
    },
    dispose: () => {
      for (const g of disposables) g.dispose();
      mat.dispose();
    },
  };
}
