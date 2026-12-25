/**
 * 0.201 / 0.202: Shared 3D Parachute Rig for Plane & Balloon skydives.
 * Shows colorful Parkschild-striped canopy arch, suspension lines/risers, AND both articulated
 * hands gripping the steering toggles in First-Person (tuned for both 375x812 portrait & desktop),
 * plus an elaborated character in parachute harness for Third-Person exterior view.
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

function buildCanopyAndLinesParts(
  yBase: number,
  zOffset: number,
  radius: number,
  archScale: number,
  handX: number,
  handY: number,
  handZ: number,
  xScale = 1,
): Part[] {
  const parts: Part[] = [];
  const lineCol = 0x2b221a;
  const riserCol = 0x1d2b24;
  const segs = CANOPY_PALETTE.length;

  for (let i = 0; i < segs; i += 1) {
    const u = (i / (segs - 1)) * 2 - 1;
    const ang = u * 0.92;
    const cx = Math.sin(ang) * radius;
    const cy = yBase + Math.cos(ang) * (radius * archScale);
    parts.push({
      shape: "box",
      x: cx * xScale,
      y: cy,
      z: zOffset,
      sx: radius * 0.28 * Math.max(xScale, 0.62),
      sy: 0.14,
      sz: radius * 0.68,
      color: CANOPY_PALETTE[i]!,
      rz: -ang * 0.8 * xScale,
    });
  }

  // Suspension lines from canopy ribs down to left/right risers above the hands
  const anchors: [number, number][] = [
    [-radius * 0.78, zOffset - radius * 0.22],
    [-radius * 0.78, zOffset + radius * 0.22],
    [-radius * 0.34, zOffset - radius * 0.24],
    [-radius * 0.34, zOffset + radius * 0.24],
    [radius * 0.34, zOffset - radius * 0.24],
    [radius * 0.34, zOffset + radius * 0.24],
    [radius * 0.78, zOffset - radius * 0.22],
    [radius * 0.78, zOffset + radius * 0.22],
  ];
  for (const [ax, az] of anchors) {
    const axS = ax * xScale;
    const bx = ax < 0 ? -handX : handX;
    const bz = handZ;
    const ratio = Math.max(-0.95, Math.min(0.95, ax / radius));
    const topY = yBase + Math.cos(Math.asin(ratio)) * (radius * archScale) - 0.05;
    const botY = handY + 0.1;
    const dx = axS - bx;
    const dy = topY - botY;
    const dz = az - bz;
    const len = Math.hypot(dx, dy, dz);
    const rx = Math.atan2(dz, dy);
    const rz = -Math.atan2(dx, dy);
    parts.push({
      shape: "cyl",
      x: (axS + bx) * 0.5,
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
      box(side * handX, handY + 0.09, handZ + 0.02, 0.038, 0.26, 0.028, riserCol),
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
    // Forearm angling in cleanly from lower-left / lower-right corner
    cyl(side * 0.11, -0.22, 0.14, 0.048, 0.42, sleeve, { rx: 0.52, rz: side * 0.34 }),
    cyl(side * 0.035, -0.075, 0.045, 0.052, 0.045, cuff, { rx: 0.52, rz: side * 0.34 }),
    // Palm & fingers wrapped around steering toggle
    ball(0, 0, 0, 0.056, skin),
    box(0, 0.014, -0.032, 0.082, 0.054, 0.05, skin),
    ball(-side * 0.044, 0.024, -0.01, 0.024, skin),
    // Steering toggle handle & gold brake loop
    box(0, -0.018, -0.046, 0.135, 0.038, 0.036, toggleCol),
    box(0, 0.058, -0.042, 0.024, 0.115, 0.022, strapCol),
    // Brake line continuing upward from toggle toward canopy
    cyl(side * 0.09, 0.68, -0.36, 0.011, 1.38, 0x2b221a, { rx: -0.44, rz: -side * 0.14 }),
  ];
}

function noCull(mesh: THREE.Mesh): THREE.Mesh {
  mesh.frustumCulled = false;
  return mesh;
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
  root.rotation.order = "YXZ";

  // --- First-Person group (camera at 0,0,0 looking along -Z) ---
  // Tuned for BOTH iPhone 11 portrait (375x812, half-hFOV ~21 deg) and desktop (1280x800):
  // - Colorful canopy arch sits across the upper viewport edge (z = -1.62, y = 0.85..1.18)
  // - Suspension lines & risers stream down both sides
  // - Both hands & red/gold steering toggles sit clearly in lower-left/right (x = +/-0.21, y = -0.27, z = -0.78)
  const fpGroup = new THREE.Group();
  const fpCanopyGeo = track(compose(buildCanopyAndLinesParts(0.56, -1.62, 1.48, 0.42, 0.21, -0.24, -0.78, 0.46)));
  // 0.202: From below, the canopy underside faces away from the sun and rendered nearly black.
  // Unlit vertex colors keep the colorful stripes clearly readable in First-Person.
  const fpCanopyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false });
  disposables.push(fpCanopyMat as unknown as THREE.BufferGeometry);
  fpGroup.add(noCull(new THREE.Mesh(fpCanopyGeo, fpCanopyMat)));

  const leftHandGroup = new THREE.Group();
  leftHandGroup.position.set(-0.21, -0.27, -0.78);
  leftHandGroup.add(noCull(new THREE.Mesh(track(compose(buildHandToggleParts(-1))), mat)));

  const rightHandGroup = new THREE.Group();
  rightHandGroup.position.set(0.21, -0.27, -0.78);
  rightHandGroup.add(noCull(new THREE.Mesh(track(compose(buildHandToggleParts(1))), mat)));

  fpGroup.add(leftHandGroup, rightHandGroup);
  root.add(fpGroup);

  // --- Third-Person group (full elaborated skydiver character hanging under canopy) ---
  const tpGroup = new THREE.Group();
  const tpCanopyGeo = track(compose(buildCanopyAndLinesParts(1.35, 0, 2.95, 0.62, 0.36, 0.32, 0)));
  tpGroup.add(noCull(new THREE.Mesh(tpCanopyGeo, mat)));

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
  const diverMesh = noCull(new THREE.Mesh(track(compose(diverParts)), mat));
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
      const bob = Math.sin(timeSec * 2.6) * 0.014;
      const pullL = Math.max(0, -steerX) * 0.095;
      const pullR = Math.max(0, steerX) * 0.095;
      leftHandGroup.position.y = -0.27 - pullL + bob;
      rightHandGroup.position.y = -0.27 - pullR - bob;
      leftHandGroup.rotation.z = -pullL * 0.85;
      rightHandGroup.rotation.z = pullR * 0.85;
    },
    dispose: () => {
      for (const g of disposables) g.dispose();
      mat.dispose();
    },
  };
}
