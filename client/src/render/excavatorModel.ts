import * as THREE from "three";
import { buildHardHat } from "./riderGear.ts";
import { HUE, Yard, type P3 } from "./shipyard.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { poseSitting } from "./riderRig.ts";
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

/**
 * 0.205: Detailed 3D industrial Kettenbagger (tracked excavator) with rotating cab,
 * 3-part hydraulic arm (boom + stick + tilting bucket with visible dirt mound),
 * and a real resident AvatarRig operator wearing hard hat & hi-vis vest.
 * Facing +Z when yaw = 0. Scale is tuned cleanly to Cityline's 10-unit city tiles.
 */
export function buildExcavatorRig(operatorConfig?: AvatarConfig): ExcavatorRig {
  const root = new THREE.Group();
  root.name = "cityline-excavator";

  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.04 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff2c2, emissive: 0xffd268, emissiveIntensity: 0.6, roughness: 0.3 });
  const solid = (yard: Yard, parent: THREE.Object3D): void => {
    const mesh = new THREE.Mesh(yard.done(), paint);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  };
  const frame = 0x74626f;

  // 1. Fahrwerk: Kettenrahmen mit Laufrollen, darum die Kettenglieder als Instanzen
  const under = new Yard();
  for (const side of [-1, 1] as const) {
    const x = side * 1.12;
    under.block([x, 0.26, 0], [0.4, 0.4, 2.9], frame, 0.05);
    for (const z of [-1.4, 1.4]) {
      under.cyl([x, 0.45, z], 0.34, 0.5, HUE.plum, [0, 0, Math.PI / 2], 14).cyl([x, 0.45, z], 0.2, 0.62, HUE.yellow, [0, 0, Math.PI / 2], 10).cyl([x, 0.45, z], 0.08, 0.68, HUE.plum, [0, 0, Math.PI / 2], 8);
    }
    for (const z of [-0.84, -0.42, 0, 0.42, 0.84]) under.cyl([x, 0.2, z], 0.13, 0.52, HUE.plum, [0, 0, Math.PI / 2], 10).cyl([x, 0.2, z], 0.06, 0.58, HUE.yellow, [0, 0, Math.PI / 2], 8);
    for (const z of [-0.5, 0.5]) under.cyl([x, 0.7, z], 0.09, 0.5, HUE.plum, [0, 0, Math.PI / 2], 8);
    under.box([x + side * 0.21, 0.46, 0], [0.02, 0.14, 1.9], HUE.yellow);
  }
  under.block([0, 0.42, 0], [1.9, 0.32, 1.5], frame, 0.08).cyl([0, 0.86, 0], 0.94, 0.24, HUE.plum, undefined, 18, 0.86);
  solid(under, root);

  const LINKS = 26;
  const TURN = 0.42;
  const HALF = 1.4;
  const loop = 4 * HALF + 2 * Math.PI * TURN;
  const linkYard = new Yard();
  linkYard.box([0, 0, 0], [0.66, 0.06, (loop / LINKS) * 0.96], HUE.plumDark).box([0, 0.045, 0], [0.66, 0.05, 0.07], HUE.plum);
  const linkGeo = linkYard.done();
  const tracks = ([-1, 1] as const).map((side) => {
    const mesh = new THREE.InstancedMesh(linkGeo, paint, LINKS);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
    return { mesh, x: side * 1.12, phase: Number.NaN };
  });
  const link = new THREE.Object3D();
  /** Glieder laufen oben nach vorn, um das Rad und unten zurück. */
  const rollTrack = (track: (typeof tracks)[number], phase: number): void => {
    if (track.phase === phase) return;
    track.phase = phase;
    for (let i = 0; i < LINKS; i += 1) {
      let d = ((((i / LINKS) * loop + phase * 2.84) % loop) + loop) % loop;
      let angle = 0;
      if (d < 2 * HALF) link.position.set(track.x, 0.45 + TURN, d - HALF);
      else if ((d -= 2 * HALF) < Math.PI * TURN) {
        angle = d / TURN;
        link.position.set(track.x, 0.45 + Math.cos(angle) * TURN, HALF + Math.sin(angle) * TURN);
      } else if ((d -= Math.PI * TURN) < 2 * HALF) {
        angle = Math.PI;
        link.position.set(track.x, 0.45 - TURN, HALF - d);
      } else {
        angle = Math.PI + (d - 2 * HALF) / TURN;
        link.position.set(track.x, 0.45 + Math.cos(angle) * TURN, -HALF + Math.sin(angle) * TURN);
      }
      link.rotation.set(angle, 0, 0);
      link.updateMatrix();
      track.mesh.setMatrixAt(i, link.matrix);
    }
    track.mesh.instanceMatrix.needsUpdate = true;
  };

  // 2. Oberwagen: Plattform, Motorhaube, Gegengewicht, Auspuff
  const turret = new THREE.Group();
  turret.position.set(0, 0.98, 0);
  root.add(turret);
  const house = new Yard();
  house.block([0, 0, -0.2], [2.45, 0.34, 3.2], frame, 0.08);
  house.block([0.55, 0.34, -0.55], [1.3, 0.9, 1.7], HUE.yellow, 0.1).block([0.55, 1.2, -0.62], [0.9, 0.1, 0.9], HUE.ochre, 0.04);
  for (let i = 0; i < 5; i += 1) house.box([1.205, 0.92 - i * 0.1, -0.7], [0.02, 0.05, 0.8], HUE.plum);
  house.box([1.21, 0.5, -0.4], [0.02, 0.12, 1.2], HUE.cream);
  house.block([0, 0.3, -1.66], [2.42, 0.94, 0.72], HUE.ochre, 0.16);
  for (let i = 0; i < 8; i += 1) {
    const x = -0.96 + i * 0.24;
    house.quad([x + 0.12, 0.5, -2.03], [x, 0.5, -2.03], [x + 0.1, 0.74, -2.03], [x + 0.22, 0.74, -2.03], i % 2 ? HUE.cream : HUE.brick);
  }
  house.cyl([0.92, 1.55, -1.05], 0.075, 0.66, HUE.plum, undefined, 9).cyl([0.92, 1.92, -1.08], 0.06, 0.16, HUE.plumDark, [-0.5, 0, 0], 8);
  for (const x of [0.2, 1.1]) house.bar([x, 1.24, 0.24], [x, 1.62, 0.24], 0.025, HUE.cream, 5);
  house.bar([0.2, 1.62, 0.24], [1.1, 1.62, 0.24], 0.028, HUE.cream, 5);
  house.block([0.38, 0.3, 0.86], [0.62, 0.52, 0.72], HUE.ochre, 0.06).cyl([0.38, 0.68, 0.96], 0.14, 0.7, HUE.plum, [0, 0, Math.PI / 2], 9);
  house.box([-1.24, 0.14, 0.35], [0.14, 0.04, 0.6], HUE.plum);
  solid(house, turret);

  // Kabine links neben dem Ausleger
  const cab = new THREE.Group();
  cab.position.set(-0.56, 0.34, 0.35);
  turret.add(cab);
  const cabin = new Yard();
  cabin.block([0, 0, 0], [1.18, 0.1, 1.55], HUE.plum, 0.03);
  for (const x of [-0.55, 0.55]) {
    cabin.box([x, 0.34, -0.02], [0.07, 0.5, 1.42], HUE.yellow);
    for (const z of [-0.72, -0.06]) cabin.bar([x, 0.08, z], [x, 1.7, z], 0.045, HUE.plum, 5);
    cabin.bar([x, 0.08, 0.74], [x * 0.98, 1.7, 0.62], 0.045, HUE.plum, 5);
  }
  cabin.box([0, 0.34, -0.74], [1.1, 0.5, 0.06], HUE.yellow).box([0, 0.22, 0.74], [1.1, 0.26, 0.05], HUE.yellow).box([-0.6, 0.62, 0.1], [0.03, 0.05, 0.2], HUE.cream);
  cabin.block([0, 1.68, -0.02], [1.3, 0.14, 1.66], HUE.yellow, 0.05).cyl([-0.36, 1.88, -0.5], 0.09, 0.14, HUE.orange, undefined, 9, 0.07);
  cabin.bar([-0.6, 1.3, 0.72], [-0.78, 1.34, 0.8], 0.018, HUE.plum).box([-0.8, 1.3, 0.8], [0.05, 0.3, 0.16], HUE.plum);
  cabin.block([0, 0.1, -0.2], [0.5, 0.42, 0.5], HUE.plum, 0.05, HUE.teal).block([0, 0.5, -0.46], [0.5, 0.62, 0.13], HUE.teal, 0.05);
  for (const side of [-1, 1]) {
    cabin.block([side * 0.38, 0.1, 0.02], [0.18, 0.5, 0.6], frame, 0.03);
    cabin.bar([side * 0.36, 0.58, 0.22], [side * 0.34, 0.86, 0.3], 0.02, HUE.plum, 5).ball([side * 0.34, 0.87, 0.3], 0.045, HUE.brick);
  }
  for (const x of [-0.12, 0.12]) cabin.box([x, 0.16, 0.5], [0.1, 0.03, 0.2], HUE.steel, [-0.4, 0, 0]);
  solid(cabin, cab);
  const lamps = new Yard();
  for (const x of [-0.4, 0.4]) lamps.cyl([x, 1.76, 0.83], 0.085, 0.08, 0xffffff, [Math.PI / 2, 0, 0], 9);
  lampMat.vertexColors = true;
  cab.add(new THREE.Mesh(lamps.done(), lampMat));

  const panes = new Yard();
  const pane = (a: P3, b: P3, c: P3, d: P3): void => void panes.quad(a, b, c, d, HUE.glass).quad(b, a, d, c, HUE.glass);
  pane([-0.52, 0.36, 0.73], [0.52, 0.36, 0.73], [0.5, 1.66, 0.62], [-0.5, 1.66, 0.62]);
  pane([-0.5, 0.6, -0.74], [0.5, 0.6, -0.74], [0.5, 1.66, -0.74], [-0.5, 1.66, -0.74]);
  for (const x of [-0.56, 0.56]) pane([x, 0.6, -0.7], [x, 0.6, 0.7], [x, 1.66, 0.6], [x, 1.66, -0.7]);
  const glass = new THREE.Mesh(panes.done(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.26, depthWrite: false }));
  glass.renderOrder = 2;
  cab.add(glass);

  // Real polished resident character model (AvatarRig) seated in the cab, hands on the joysticks
  const operatorGroup = new THREE.Group();
  const avatar = buildAvatarRig({ ...(operatorConfig ?? defaultAvatarForSeed("excavator-205")), shirtStyle: "hivis", bottomStyle: "cargo", accessory: "none", hairStyle: "buzz" }, { articulated: true, detail: 0.6 });
  (avatar.userData.head as THREE.Object3D | undefined)?.add(buildHardHat(HUE.yellow));
  avatar.scale.setScalar(0.8);
  avatar.position.set(0, 0.1, -0.16);
  poseSitting(avatar, { foot: [0.13, 0.1, 0.6], hand: [0.42, 1.0, 0.58], bend: 0.08 });
  operatorGroup.add(avatar);
  cab.add(operatorGroup);

  // First-Person camera eye anchor inside cab (looking forward at the boom & bucket!)
  const cabEye = new THREE.Object3D();
  cabEye.position.set(0, 1.32, 0.16);
  cab.add(cabEye);

  // 3. Ausleger, Stiel und Löffel
  const boomPivot = new THREE.Group();
  boomPivot.position.set(0.38, 0.68, 0.96);
  turret.add(boomPivot);
  const boom = new Yard();
  boom.prism([[0.06, -0.24], [2.5, 1.02], [2.2, 1.62], [-0.24, 0.2]], () => 0.2, HUE.yellow).prism([[2.5, 1.02], [4.3, 0.7], [4.26, 1.06], [2.2, 1.62]], () => 0.18, HUE.yellow);
  for (const side of [-1, 1]) {
    // Kastenrahmen angedeutet: helle Einlage und Bolzen
    boom.quad(...((side > 0 ? [[0.206, 0.12, 0.45], [0.206, 0.98, 2.1], [0.206, 1.2, 2.0], [0.206, 0.36, 0.36]].reverse() : [[-0.206, 0.12, 0.45], [-0.206, 0.98, 2.1], [-0.206, 1.2, 2.0], [-0.206, 0.36, 0.36]]) as unknown as [P3, P3, P3, P3]), HUE.cream);
    boom.bar([side * 0.29, -0.16, 0.3], [side * 0.29, 0.5, 1.35], 0.075, HUE.plum, 8).bar([side * 0.29, 0.48, 1.32], [side * 0.29, 1.04, 2.2], 0.042, HUE.steel, 8);
  }
  boom.cyl([0, 1.08, 2.24], 0.09, 0.72, HUE.plum, [0, 0, Math.PI / 2], 8).cyl([0, 0.88, 4.18], 0.13, 0.52, HUE.plum, [0, 0, Math.PI / 2], 9);
  boom.bar([0, 1.74, 2.2], [0, 1.52, 3.2], 0.08, HUE.plum, 8).bar([0, 1.53, 3.15], [0, 1.28, 4.0], 0.045, HUE.steel, 8).box([0, 1.64, 2.24], [0.14, 0.24, 0.2], HUE.ochre);
  solid(boom, boomPivot);

  const stickPivot = new THREE.Group();
  stickPivot.position.set(0, 0.88, 4.18);
  boomPivot.add(stickPivot);
  const stick = new Yard();
  stick.prism([[-0.12, -2.5], [0.12, -2.5], [0.24, -0.1], [0.02, 0.42], [-0.26, 0.42]], () => 0.15, HUE.yellow);
  stick.bar([0, 0.05, -0.32], [0, -1.15, -0.32], 0.07, HUE.plum, 8).bar([0, -1.1, -0.32], [0, -2.0, -0.26], 0.042, HUE.steel, 8).box([0, 0.0, -0.24], [0.14, 0.16, 0.18], HUE.ochre);
  for (const side of [-1, 1]) stick.bar([side * 0.18, -2.05, -0.1], [side * 0.18, -2.3, -0.34], 0.035, HUE.plum, 5);
  stick.cyl([0, -2.42, 0], 0.1, 0.5, HUE.plum, [0, 0, Math.PI / 2], 9);
  solid(stick, stickPivot);

  const bucketPivot = new THREE.Group();
  bucketPivot.position.set(0, -2.42, 0);
  stickPivot.add(bucketPivot);
  const bucket = new Yard();
  const curve: [number, number][] = [[0.12, 0.02], [-0.2, -0.02], [-0.38, -0.22], [-0.36, -0.48], [-0.16, -0.68], [0.2, -0.76], [0.56, -0.7]];
  const lipTop: [number, number] = [0.42, -0.12];
  for (let i = 0; i < curve.length - 1; i += 1) {
    const [[z0, y0], [z1, y1]] = [curve[i]!, curve[i + 1]!];
    bucket.quad([-0.53, y0, z0], [-0.53, y1, z1], [0.53, y1, z1], [0.53, y0, z0], HUE.plumDark).quad([0.53, y0, z0], [0.53, y1, z1], [-0.53, y1, z1], [-0.53, y0, z0], frame);
    for (const x of [-0.53, 0.53]) bucket.tri([x, lipTop[1], lipTop[0]], [x, y0, z0], [x, y1, z1], frame).tri([x, lipTop[1], lipTop[0]], [x, y1, z1], [x, y0, z0], frame);
  }
  for (const x of [-0.53, 0.53]) bucket.bar([x, -0.12, 0.42], [x, -0.7, 0.56], 0.035, HUE.plum);
  bucket.box([0, -0.71, 0.54], [1.1, 0.06, 0.1], HUE.plum);
  for (let i = 0; i < 5; i += 1) bucket.geo(new THREE.ConeGeometry(0.07, 0.26, 4), HUE.cream, [-0.44 + i * 0.22, -0.7, 0.68], [Math.PI / 2 + 0.12, 0, 0]);
  for (const x of [-0.18, 0.18]) bucket.box([x, 0.02, -0.02], [0.07, 0.3, 0.3], HUE.ochre);
  solid(bucket, bucketPivot);

  // Visible dynamic dirt mound inside the bucket!
  const mound = new THREE.IcosahedronGeometry(0.48, 1);
  const dirtMound = new THREE.Mesh(mound, new THREE.MeshStandardMaterial({ color: 0x9a6b42, roughness: 0.96, flatShading: true }));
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

    rollTrack(tracks[0]!, pose.trackPhaseL);
    rollTrack(tracks[1]!, pose.trackPhaseR);
  };

  for (const track of tracks) rollTrack(track, 0);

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
