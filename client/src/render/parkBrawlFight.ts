import * as THREE from "three";
import type { BrawlEvent, BrawlFighterState, BrawlMatchState, BrawlSide } from "../../../shared/src/brawl.ts";
import { otherSide } from "../../../shared/src/brawl.ts";
import { ballPart as ball, box, compose, cylPart as cyl } from "./models.ts";

const WALK_Y = 0.08;
/** 0.197: Balanced boxing distance & eye-level framing so opponent's head, torso & fists stay centered on portrait phones and desktop. */
const FIGHTER_DIST = 2.65;
const EYE_HEIGHT = 1.32;
const LOOK_AT_Y = 1.16;
const LOOK_AT_KO_Y = 0.78;
const FOV_PORTRAIT = 60;
const FOV_LANDSCAPE = 52;
const FIGHT_NEAR = 0.12;

export interface BrawlCameraFraming {
  fighterDist: number;
  eyeY: number;
  lookAtY: number;
  fov: number;
  near: number;
}

/** Pure camera framing helper for First-Person Brawl mode (portrait & landscape). */
export function computeBrawlCameraFraming(aspect: number, oppKo = false): BrawlCameraFraming {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  return {
    fighterDist: FIGHTER_DIST,
    eyeY: WALK_Y + EYE_HEIGHT,
    lookAtY: WALK_Y + (oppKo ? LOOK_AT_KO_Y : LOOK_AT_Y),
    fov: safeAspect < 1 ? FOV_PORTRAIT : FOV_LANDSCAPE,
    near: FIGHT_NEAR,
  };
}

interface Spark {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  spin: number;
}

interface ImpactRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface OpponentRig {
  root: THREE.Group;
  body: THREE.Group;
  hips: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  faceNormal: THREE.Group;
  faceWince: THREE.Group;
  faceKo: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  telegraph: THREE.Group;
  koStars: THREE.Group;
}

function buildOpponentRig(shirtColor: number, mat: THREE.Material): OpponentRig {
  const skin = 0xe9cfa6;
  const skinShade = 0xd6b485;
  const trousers = 0x2d3a4c;
  const shoe = 0x2b221e;
  const belt = 0x3b281c;
  const tape = 0xf4e8cf;
  const hair = 0x3f2c1f;

  const root = new THREE.Group();
  const body = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.set(0, 0.64, 0);

  // Articulated legs for lively boxer footwork & stance bounce
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.14, 0, side === -1 ? 0.08 : -0.08);
    const mesh = new THREE.Mesh(compose([
      cyl(0, -0.26, 0, 0.095, 0.54, trousers),
      box(0, -0.57, 0.04, 0.165, 0.11, 0.28, shoe),
      box(0, -0.61, 0.05, 0.172, 0.03, 0.29, 0xede5d4),
    ]), mat);
    leg.add(mesh);
    hips.add(leg);
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Pelvis + belt
  const pelvisMesh = new THREE.Mesh(compose([
    box(0, 0.02, 0, 0.42, 0.16, 0.24, trousers),
    box(0, 0.1, 0, 0.44, 0.055, 0.255, belt),
    box(0, 0.1, 0.13, 0.08, 0.06, 0.02, 0xd9a84e),
  ]), mat);
  hips.add(pelvisMesh);

  // Articulated upper torso for punch twist & hit recoil
  const torso = new THREE.Group();
  torso.position.set(0, 0.12, 0);
  const torsoMesh = new THREE.Mesh(compose([
    box(0, 0.24, 0, 0.48, 0.46, 0.26, shirtColor),
    // Collar + shirt trim
    cyl(0, 0.47, 0, 0.11, 0.08, skin),
    box(0, 0.44, 0.12, 0.18, 0.08, 0.04, tape),
    // Broad shoulder caps
    ball(-0.27, 0.39, 0, 0.105, shirtColor),
    ball(0.27, 0.39, 0, 0.105, shirtColor),
  ]), mat);
  torso.add(torsoMesh);

  // Expressive head with swappable facial states (normal / wince / KO)
  const head = new THREE.Group();
  head.position.set(0, 0.62, 0);
  const headBase = new THREE.Mesh(compose([
    ball(0, 0, 0, 0.19, skin),
    // Sculpted hair cap + sideburns
    ball(0, 0.095, -0.02, 0.188, hair, 0.1),
    box(-0.17, 0.02, 0.02, 0.04, 0.11, 0.09, hair),
    box(0.17, 0.02, 0.02, 0.04, 0.11, 0.09, hair),
    // Ears & nose
    ball(-0.185, -0.01, 0, 0.042, skinShade),
    ball(0.185, -0.01, 0, 0.042, skinShade),
    ball(0, -0.015, 0.19, 0.032, skinShade),
  ]), mat);
  head.add(headBase);

  // Face 1: Normal / determined boxer
  const faceNormal = new THREE.Group();
  faceNormal.add(new THREE.Mesh(compose([
    // Eye whites
    ball(-0.065, 0.02, 0.168, 0.032, 0xfaf7f0),
    ball(0.065, 0.02, 0.168, 0.032, 0xfaf7f0),
    // Pupils
    ball(-0.062, 0.018, 0.19, 0.018, 0x1a1410),
    ball(0.062, 0.018, 0.19, 0.018, 0x1a1410),
    // Determined angry eyebrows
    box(-0.068, 0.062, 0.178, 0.082, 0.024, 0.024, 0x201712, { rz: -0.34 }),
    box(0.068, 0.062, 0.178, 0.082, 0.024, 0.024, 0x201712, { rz: 0.34 }),
    // Determined grimace mouth
    box(0, -0.072, 0.175, 0.09, 0.026, 0.022, 0x6b2824),
    box(0, -0.072, 0.185, 0.062, 0.012, 0.01, 0xfaf5e8),
  ]), mat));
  head.add(faceNormal);

  // Face 2: Hit wince / stunned (> < eyes + open shout)
  const faceWince = new THREE.Group();
  faceWince.visible = false;
  faceWince.add(new THREE.Mesh(compose([
    // Squeezed > < eyes
    box(-0.065, 0.032, 0.182, 0.062, 0.016, 0.018, 0x1e1510, { rz: -0.45 }),
    box(-0.065, 0.008, 0.182, 0.062, 0.016, 0.018, 0x1e1510, { rz: 0.45 }),
    box(0.065, 0.032, 0.182, 0.062, 0.016, 0.018, 0x1e1510, { rz: 0.45 }),
    box(0.065, 0.008, 0.182, 0.062, 0.016, 0.018, 0x1e1510, { rz: -0.45 }),
    // Raised pain brows
    box(-0.07, 0.07, 0.176, 0.075, 0.02, 0.02, 0x201712, { rz: 0.25 }),
    box(0.07, 0.07, 0.176, 0.075, 0.02, 0.02, 0x201712, { rz: -0.25 }),
    // Open grimacing mouth
    box(0, -0.075, 0.176, 0.088, 0.056, 0.025, 0x5c1c18),
  ]), mat));
  head.add(faceWince);

  // Face 3: K.O. dizzy (X X eyes + slack mouth)
  const faceKo = new THREE.Group();
  faceKo.visible = false;
  faceKo.add(new THREE.Mesh(compose([
    box(-0.065, 0.022, 0.182, 0.072, 0.018, 0.018, 0x1a120e, { rz: 0.78 }),
    box(-0.065, 0.022, 0.182, 0.072, 0.018, 0.018, 0x1a120e, { rz: -0.78 }),
    box(0.065, 0.022, 0.182, 0.072, 0.018, 0.018, 0x1a120e, { rz: 0.78 }),
    box(0.065, 0.022, 0.182, 0.072, 0.018, 0.018, 0x1a120e, { rz: -0.78 }),
    ball(0, -0.076, 0.178, 0.036, 0x4d1815),
  ]), mat));
  head.add(faceKo);

  torso.add(head);

  // Articulated arms with sleeves, cuffs & taped boxer fists
  const makeArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.31, 0.39, 0.03);
    const arm = new THREE.Mesh(compose([
      // Upper arm sleeve
      cyl(0, -0.15, 0, 0.074, 0.32, shirtColor),
      // Sleeve cuff
      cyl(0, -0.29, 0.02, 0.072, 0.038, tape),
      // Bent forearm
      cyl(0, -0.36, 0.09, 0.062, 0.24, skin, { rx: 0.65 }),
      // Wrist wrap
      cyl(0, -0.43, 0.17, 0.066, 0.055, tape, { rx: 0.65 }),
      // Chunky boxer fist
      box(0, -0.47, 0.24, 0.145, 0.135, 0.155, skin),
      box(-side * 0.065, -0.45, 0.22, 0.05, 0.055, 0.085, skinShade),
    ]), mat);
    pivot.add(arm);
    torso.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Double-layered bright telegraph cue around right fist for heavy hook windup
  const telegraph = new THREE.Group();
  telegraph.position.set(0, -0.47, 0.28);
  telegraph.visible = false;
  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.15, 0.25, 20),
    new THREE.MeshBasicMaterial({ color: 0xffb830, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthTest: false }),
  );
  const innerGlow = new THREE.Mesh(
    new THREE.CircleGeometry(0.15, 16),
    new THREE.MeshBasicMaterial({ color: 0xff5a20, side: THREE.DoubleSide, transparent: true, opacity: 0.42, depthTest: false }),
  );
  telegraph.add(outerRing, innerGlow);
  rightArm.add(telegraph);

  // Orbiting K.O. golden stars
  const koStars = new THREE.Group();
  koStars.position.set(0, 0.96, 0);
  koStars.visible = false;
  const starGeo = new THREE.OctahedronGeometry(0.075, 0);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  for (let i = 0; i < 5; i += 1) {
    const s = new THREE.Mesh(starGeo, starMat);
    const a = (i / 5) * Math.PI * 2;
    s.position.set(Math.cos(a) * 0.34, Math.sin(a * 2) * 0.04, Math.sin(a) * 0.34);
    koStars.add(s);
  }
  torso.add(koStars);

  hips.add(torso);
  body.add(hips);
  root.add(body);
  return {
    root,
    body,
    hips,
    leftLeg,
    rightLeg,
    torso,
    head,
    faceNormal,
    faceWince,
    faceKo,
    leftArm,
    rightArm,
    telegraph,
    koStars,
  };
}

function buildFirstPersonArm(side: -1 | 1, shirtColor: number, mat: THREE.Material): THREE.Group {
  const skin = 0xe9cfa6;
  const skinShade = 0xd7b687;
  const cuff = 0xf4e8cf;
  const wrap = 0xc93b2b;
  const g = new THREE.Group();
  // Forearm extending toward -Z (forward from camera)
  const mesh = new THREE.Mesh(compose([
    // Sleeve
    cyl(0, -0.02, 0.25, 0.072, 0.36, shirtColor, { rx: Math.PI / 2 }),
    // Crisp cuff band
    cyl(0, -0.02, 0.068, 0.068, 0.04, cuff, { rx: Math.PI / 2 }),
    // Forearm skin + wrist tape
    cyl(0, -0.015, -0.015, 0.056, 0.14, skin, { rx: Math.PI / 2 }),
    cyl(0, -0.012, -0.055, 0.06, 0.048, cuff, { rx: Math.PI / 2 }),
    // Sculpted fist + boxing tape wrap + thumb + knuckle ridge
    box(0, -0.004, -0.125, 0.132, 0.12, 0.145, skin),
    box(0, 0.002, -0.128, 0.136, 0.058, 0.075, wrap),
    box(-side * 0.07, 0.02, -0.102, 0.052, 0.056, 0.09, skinShade, { ry: side * 0.36 }),
    box(0, 0.01, -0.194, 0.122, 0.08, 0.032, skinShade),
  ]), mat);
  g.add(mesh);
  return g;
}

/**
 * 0.183: Upgraded First-Person 3D Park-Prügelei fight renderer.
 * Wide portrait-safe camera & dynamic FOV (cleanly restored on exit), articulated 3D boxer animations
 * with expressive facial reactions, hit-stop freeze frames, impact shockwaves, and punch-tilt camera.
 */
export class ParkBrawlFightRenderer {
  readonly group = new THREE.Group();
  private readonly mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0.04 });
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.068, 0);
  private readonly ringGeo = new THREE.RingGeometry(0.08, 0.15, 20);
  private readonly fpRoot = new THREE.Group();
  private fpLeft: THREE.Group | null = null;
  private fpRight: THREE.Group | null = null;
  private opp: OpponentRig | null = null;
  private sparks: Spark[] = [];
  private rings: ImpactRing[] = [];

  private active = false;
  private center = new THREE.Vector3();
  private axis = new THREE.Vector3(0, 0, -1); // direction from local fighter toward opponent
  private startCamPos = new THREE.Vector3();
  private startCamLook = new THREE.Vector3();
  private savedFov = 45;
  private savedNear = 0.5;
  private cameraRef: THREE.PerspectiveCamera | null = null;

  private entryBlend = 0;
  private shake = 0;
  private hitStop = 0;
  private punchTilt = 0;
  private oppRecoilZ = 0;
  private oppKoBlend = 0;
  private oppBlockPulse = 0;
  private time = 0;
  private lastEventSeq = 0;
  private localShirt = 0xd45a3c;
  private oppShirt = 0x2f7d9a;

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpLook = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpCurLook = new THREE.Vector3();
  private readonly tmpOppBase = new THREE.Vector3();

  constructor() {
    this.group.visible = false;
    this.group.add(this.fpRoot);
  }

  isActive(): boolean {
    return this.active;
  }

  brawlCenter(): { x: number; z: number } | null {
    return this.active ? { x: this.center.x, z: this.center.z } : null;
  }

  start(opts: {
    x: number;
    z: number;
    localSide: BrawlSide;
    localShirt: number;
    oppShirt: number;
    camera: THREE.PerspectiveCamera;
    camTarget: THREE.Vector3;
  }): void {
    this.clearRigs();
    this.active = true;
    this.group.visible = true;
    this.center.set(opts.x, WALK_Y, opts.z);
    // Fighter A faces -Z, Fighter B faces +Z so both stand face-to-face on the same path spot
    this.axis.set(0, 0, opts.localSide === "A" ? -1 : 1);
    this.startCamPos.copy(opts.camera.position);
    this.startCamLook.copy(opts.camTarget);
    this.savedFov = opts.camera.fov;
    this.savedNear = opts.camera.near;
    this.cameraRef = opts.camera;
    // 0.197: Clear any park UI view offset immediately so the fight horizon is never shifted upward.
    opts.camera.clearViewOffset();
    opts.camera.updateProjectionMatrix();

    this.entryBlend = 0;
    this.shake = 0;
    this.hitStop = 0;
    this.punchTilt = 0;
    this.oppRecoilZ = 0;
    this.oppKoBlend = 0;
    this.oppBlockPulse = 0;
    this.time = 0;
    this.lastEventSeq = 0;
    this.localShirt = opts.localShirt;
    this.oppShirt = opts.oppShirt;

    this.fpLeft = buildFirstPersonArm(-1, this.localShirt, this.mat);
    this.fpRight = buildFirstPersonArm(1, this.localShirt, this.mat);
    this.fpRoot.add(this.fpLeft, this.fpRight);

    this.opp = buildOpponentRig(this.oppShirt, this.mat);
    const oppPos = this.tmpOppBase.copy(this.center).addScaledVector(this.axis, FIGHTER_DIST * 0.5);
    this.opp.root.position.set(oppPos.x, WALK_Y, oppPos.z);
    // Face back toward local fighter
    this.opp.root.rotation.y = Math.atan2(-this.axis.x, -this.axis.z);
    this.group.add(this.opp.root);
  }

  stop(): void {
    if (this.cameraRef) {
      this.cameraRef.fov = this.savedFov;
      this.cameraRef.near = this.savedNear;
      this.cameraRef.updateProjectionMatrix();
      this.cameraRef = null;
    }
    this.active = false;
    this.group.visible = false;
    this.clearRigs();
  }

  private clearRigs(): void {
    const disposeRig = (root: THREE.Object3D) => {
      const seen = new Set<THREE.BufferGeometry>();
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry && mesh.geometry !== this.sparkGeo && mesh.geometry !== this.ringGeo && !seen.has(mesh.geometry)) {
          seen.add(mesh.geometry);
          mesh.geometry.dispose();
        }
      });
    };
    if (this.fpLeft) { this.fpRoot.remove(this.fpLeft); disposeRig(this.fpLeft); this.fpLeft = null; }
    if (this.fpRight) { this.fpRoot.remove(this.fpRight); disposeRig(this.fpRight); this.fpRight = null; }
    if (this.opp) { this.group.remove(this.opp.root); disposeRig(this.opp.root); this.opp = null; }
    for (const s of this.sparks) {
      this.group.remove(s.mesh);
      (s.mesh.material as THREE.Material).dispose();
    }
    this.sparks = [];
    for (const r of this.rings) {
      this.group.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    }
    this.rings = [];
  }

  private spawnImpact(kind: BrawlEvent["kind"], onOpponent: boolean): void {
    const color =
      kind === "counterHit" || kind === "ko" ? 0xffd23f
      : kind === "heavyHit" || kind === "guardBreak" ? 0xff6b35
      : kind === "block" ? 0x9ed9ff
      : 0xfff3c4;
    const isBig = kind === "ko" || kind === "counterHit" || kind === "heavyHit" || kind === "guardBreak";
    const count = kind === "ko" ? 24 : isBig ? 16 : 10;
    const base = this.tmpOppBase.copy(this.center).addScaledVector(this.axis, onOpponent ? FIGHTER_DIST * 0.42 : -FIGHTER_DIST * 0.25);
    base.y = WALK_Y + 1.24;

    for (let i = 0; i < count; i += 1) {
      const m = new THREE.Mesh(
        this.sparkGeo,
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 }),
      );
      m.position.copy(base);
      const ang = Math.random() * Math.PI * 2;
      const spd = (isBig ? 2.1 : 1.4) + Math.random() * (isBig ? 3.2 : 2.3);
      this.group.add(m);
      this.sparks.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 0.9 + Math.random() * (isBig ? 2.8 : 2.0),
        vz: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.26,
        spin: (Math.random() > 0.5 ? 1 : -1) * (8 + Math.random() * 7),
      });
    }

    // Expanding shockwave ring on heavy / counter / guardBreak / KO / block
    if (isBig || kind === "block") {
      const rm = new THREE.Mesh(
        this.ringGeo,
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthTest: false }),
      );
      rm.position.copy(base);
      rm.rotation.y = Math.atan2(-this.axis.x, -this.axis.z);
      this.group.add(rm);
      this.rings.push({
        mesh: rm,
        life: 0,
        maxLife: isBig ? 0.28 : 0.2,
        maxScale: kind === "ko" ? 5.2 : isBig ? 3.8 : 2.3,
      });
    }
  }

  update(dt: number, match: BrawlMatchState, localSide: BrawlSide, camera: THREE.PerspectiveCamera): void {
    if (!this.active) return;

    const local = match.fighters[localSide];
    const oppSide = otherSide(localSide);
    const opp = match.fighters[oppSide];

    // React to new combat events (sparks + camera shake + brief hit-stop)
    if (match.lastEvent && match.lastEvent.seq !== this.lastEventSeq) {
      this.lastEventSeq = match.lastEvent.seq;
      const ev = match.lastEvent;
      if (ev.kind === "hit" || ev.kind === "heavyHit" || ev.kind === "counterHit" || ev.kind === "block" || ev.kind === "guardBreak" || ev.kind === "ko") {
        const hitOpp = ev.target === oppSide;
        this.spawnImpact(ev.kind, hitOpp);
        const big = ev.kind === "heavyHit" || ev.kind === "counterHit" || ev.kind === "guardBreak" || ev.kind === "ko";
        if (big) {
          this.hitStop = Math.max(this.hitStop, ev.kind === "ko" ? 0.065 : 0.052);
        }
        if (hitOpp) {
          if (ev.kind === "block") {
            this.oppBlockPulse = 1;
            this.shake = Math.max(this.shake, 0.22);
          } else {
            this.oppRecoilZ = Math.min(0.65, this.oppRecoilZ + (big ? 0.42 : 0.2));
            this.shake = Math.max(this.shake, big ? 0.56 : 0.24);
          }
        } else {
          this.shake = Math.max(this.shake, big ? 1.1 : ev.kind === "block" ? 0.36 : 0.65);
        }
      }
    }

    // Brief hit-stop freeze for heavy / counter / KO punchiness (visual motion pauses ~50 ms while sparks & shake live)
    const animDt = this.hitStop > 0 ? dt * 0.08 : dt;
    this.hitStop = Math.max(0, this.hitStop - dt);
    this.time += animDt;
    this.entryBlend = Math.min(1, this.entryBlend + dt / 0.34);
    this.shake = Math.max(0, this.shake - dt * 4.2);
    this.oppRecoilZ = Math.max(0, this.oppRecoilZ - animDt * 1.45);
    this.oppBlockPulse = Math.max(0, this.oppBlockPulse - animDt * 5.5);

    // Subtle camera roll/tilt during local punches & dodges
    let targetTilt = 0;
    if (local.phase === "strike" && local.move === "jabL") targetTilt = 0.032;
    else if (local.phase === "strike" && local.move === "jabR") targetTilt = -0.032;
    else if (local.phase === "strike" && local.move === "heavy") targetTilt = -0.065;
    else if (local.phase === "windup" && local.move === "heavy") targetTilt = 0.045;
    this.punchTilt += (targetTilt - this.punchTilt) * Math.min(1, dt * 16);

    // Compute lateral dodge offset & roll for local camera
    let dodgeOffset = 0;
    let dodgeRoll = 0;
    if (local.phase === "dodgeL" || local.phase === "dodgeR") {
      const p = local.stateDur > 0 ? Math.min(1, local.stateTime / local.stateDur) : 0;
      const curve = Math.sin(p * Math.PI);
      const dir = local.phase === "dodgeL" ? -1 : 1;
      dodgeOffset = dir * 0.52 * curve;
      dodgeRoll = -dir * 0.14 * curve;
    }

    // 0.197: Ensure park viewOffset stays cleared and blend into calibrated portrait/landscape framing.
    const ease = 1 - Math.pow(1 - this.entryBlend, 3);
    const framing = computeBrawlCameraFraming(camera.aspect, opp.phase === "ko");
    const desiredFov = this.savedFov + (framing.fov - this.savedFov) * ease;
    const hasViewOffset = Boolean(camera.view && camera.view.enabled);
    if (hasViewOffset || Math.abs(camera.fov - desiredFov) > 0.05 || Math.abs(camera.near - framing.near) > 0.005) {
      if (hasViewOffset) camera.clearViewOffset();
      camera.fov = desiredFov;
      camera.near = framing.near;
      camera.updateProjectionMatrix();
    }

    // Right vector perpendicular to axis
    this.tmpRight.crossVectors(this.axis, this.tmpUp).normalize();

    const eyePos = this.tmpPos
      .copy(this.center)
      .addScaledVector(this.axis, -framing.fighterDist * 0.5)
      .addScaledVector(this.tmpRight, dodgeOffset);
    eyePos.y = framing.eyeY + Math.sin(this.time * 3.6) * 0.016;
    if (local.phase === "ko") {
      eyePos.y = WALK_Y + 0.62;
    }

    // Add punch shake
    if (this.shake > 0.01) {
      const s = this.shake * 0.1;
      eyePos.x += (Math.random() - 0.5) * s;
      eyePos.y += (Math.random() - 0.5) * s;
      eyePos.z += (Math.random() - 0.5) * s;
    }

    const lookAt = this.tmpLook
      .copy(this.center)
      .addScaledVector(this.axis, framing.fighterDist * 0.5);
    lookAt.y = framing.lookAtY;

    camera.position.lerpVectors(this.startCamPos, eyePos, ease);
    const curLook = this.tmpCurLook.lerpVectors(this.startCamLook, lookAt, ease);
    camera.lookAt(curLook);
    const totalRoll = (dodgeRoll + this.punchTilt) * ease;
    if (Math.abs(totalRoll) > 0.001) {
      camera.rotateZ(totalRoll);
    }

    // Position first-person hands right in front of camera
    this.fpRoot.position.copy(camera.position);
    this.fpRoot.quaternion.copy(camera.quaternion);
    this.fpRoot.visible = ease > 0.45 && local.phase !== "ko";
    this.animateFirstPersonHands(local);

    // Animate 3D opponent
    if (this.opp) {
      this.animateOpponent(this.opp, opp, animDt);
    }

    // Update 3D hit sparks
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const sp = this.sparks[i]!;
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.group.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vy -= 6.8 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      sp.mesh.rotation.x += dt * sp.spin;
      sp.mesh.rotation.y += dt * (sp.spin * 0.75);
      const frac = 1 - sp.life / sp.maxLife;
      sp.mesh.scale.setScalar(0.45 + frac * 1.05);
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = frac;
    }

    // Update expanding impact shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i]!;
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.group.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const f = r.life / r.maxLife;
      const easeOut = 1 - (1 - f) * (1 - f);
      r.mesh.scale.setScalar(0.8 + easeOut * r.maxScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - f) * 0.88;
    }
  }

  private animateFirstPersonHands(f: BrawlFighterState): void {
    if (!this.fpLeft || !this.fpRight) return;
    const breath = Math.sin(this.time * 3.4);
    const bounce = Math.abs(Math.sin(this.time * 3.4));
    const bobX = breath * 0.015;
    const bobY = bounce * 0.014;

    // Base boxer guard pose in camera space (+X right, +Y up, -Z forward)
    let lx = -0.27 + bobX;
    let ly = -0.24 + bobY;
    let lz = -0.39;
    let lrx = 0.3;
    let lry = -0.22;
    let lrz = -0.08;

    let rx = 0.27 - bobX;
    let ry = -0.24 + bobY * 0.85;
    let rz = -0.39;
    let rrx = 0.3;
    let rry = 0.22;
    let rrz = 0.08;

    const p = f.stateDur > 0 ? Math.min(1, f.stateTime / f.stateDur) : 0;

    if (f.phase === "block") {
      // Crisp raised double-guard
      const jitter = f.hitFlash > 0.05 ? Math.sin(this.time * 60) * 0.018 * f.hitFlash : 0;
      lx = -0.11 + jitter; ly = -0.07; lz = -0.32 + f.hitFlash * 0.04; lrx = 0.62; lry = -0.52; lrz = -0.34;
      rx = 0.11 - jitter; ry = -0.07; rz = -0.32 + f.hitFlash * 0.04; rrx = 0.62; rry = 0.52; rrz = 0.34;
    } else if (f.phase === "dodgeL" || f.phase === "dodgeR") {
      const curve = Math.sin(p * Math.PI);
      const dir = f.phase === "dodgeL" ? -1 : 1;
      lx += dir * 0.06 * curve;
      rx += dir * 0.06 * curve;
      ly -= 0.04 * curve;
      ry -= 0.04 * curve;
      lrz -= dir * 0.24 * curve;
      rrz -= dir * 0.24 * curve;
    } else if (f.phase === "stunned") {
      const wob = Math.sin(this.time * 20) * 0.04;
      lx = -0.36 + wob; ly = -0.38; lz = -0.33; lrx = -0.32; lrz = 0.25;
      rx = 0.36 - wob; ry = -0.38; rz = -0.33; rrx = -0.32; rrz = -0.25;
    } else if (f.move === "jabL") {
      const ext = f.phase === "windup" ? -0.16 * p : f.phase === "strike" ? 1 : 1 - p;
      lx = -0.27 + ext * 0.24;
      ly = -0.24 + ext * 0.15;
      lz = -0.39 - ext * 0.5;
      lrx = 0.3 - ext * 0.24;
      lry = -0.22 + ext * 0.2;
      lrz = -0.08 - ext * 0.35;
      // Right guard tucks slightly back for natural boxing posture
      rx = 0.29 + ext * 0.03;
      lz -= 0.02 * ext;
    } else if (f.move === "jabR") {
      const ext = f.phase === "windup" ? -0.16 * p : f.phase === "strike" ? 1 : 1 - p;
      rx = 0.27 - ext * 0.24;
      ry = -0.24 + ext * 0.15;
      rz = -0.39 - ext * 0.5;
      rrx = 0.3 - ext * 0.24;
      rry = 0.22 - ext * 0.2;
      rrz = 0.08 + ext * 0.35;
      lx = -0.29 - ext * 0.03;
    } else if (f.move === "heavy") {
      if (f.phase === "windup") {
        // Big cocked right hook windup
        rx = 0.27 + p * 0.24;
        ry = -0.24 - p * 0.09;
        rz = -0.39 + p * 0.16;
        rry = 0.22 - p * 0.65;
        rrz = 0.08 - p * 0.35;
        lx = -0.27 - p * 0.05;
      } else if (f.phase === "strike") {
        // Sweeping power hook across center
        const arc = Math.sin(p * Math.PI);
        rx = 0.45 - p * 0.68;
        ry = -0.24 + arc * 0.2;
        rz = -0.24 - arc * 0.58;
        rry = -0.45 + p * 1.35;
        rrz = -0.25 + p * 0.85;
      } else if (f.phase === "recover") {
        rx = -0.22 + p * 0.49;
        ry = -0.22;
        rz = -0.52 + p * 0.13;
        rry = 0.72 - p * 0.5;
        rrz = 0.5 - p * 0.42;
      }
    }

    this.fpLeft.position.set(lx, ly, lz);
    this.fpLeft.rotation.set(lrx, lry, lrz);
    this.fpRight.position.set(rx, ry, rz);
    this.fpRight.rotation.set(rrx, rry, rrz);
  }

  private animateOpponent(rig: OpponentRig, opp: BrawlFighterState, dt: number): void {
    const basePos = this.tmpOppBase.copy(this.center).addScaledVector(this.axis, FIGHTER_DIST * 0.5);
    const p = opp.stateDur > 0 ? Math.min(1, opp.stateTime / opp.stateDur) : 0;

    // Facial expression selection
    const isKo = opp.phase === "ko";
    const isWince = !isKo && (opp.phase === "stunned" || opp.hitFlash > 0.12);
    rig.faceKo.visible = isKo;
    rig.faceWince.visible = isWince;
    rig.faceNormal.visible = !isKo && !isWince;

    let sideShift = 0;
    let backShift = this.oppRecoilZ;
    let bodyY = 0;
    let bodyTiltX = 0;
    let bodyTiltZ = 0;
    let torsoYaw = -0.24; // classic orthodox boxing stance angle
    let torsoTiltX = 0.06;
    let lArmX = -1.08;
    let lArmZ = 0.22;
    let rArmX = -0.96;
    let rArmZ = -0.24;
    let lLegX = 0;
    let rLegX = 0;
    let headX = 0;
    let headY = 0.18;
    let headZ = 0;

    rig.telegraph.visible = false;
    rig.koStars.visible = isKo;

    if (isKo) {
      // Smooth animated stumble & collapse instead of snapping
      this.oppKoBlend = Math.min(1, this.oppKoBlend + dt / 0.42);
      const k = 1 - Math.pow(1 - this.oppKoBlend, 3);
      bodyY = -0.52 * k;
      backShift += 0.42 * k;
      bodyTiltX = -0.82 * k;
      bodyTiltZ = Math.sin(this.time * 4.2) * 0.08 * k;
      torsoYaw = 0;
      lArmX = -0.25; lArmZ = 0.65 * k;
      rArmX = -0.25; rArmZ = -0.65 * k;
      lLegX = 0.35 * k;
      rLegX = -0.25 * k;
      rig.koStars.rotation.y = this.time * 4.8;
      headX = -0.35 * k;
      headZ = Math.sin(this.time * 5.6) * 0.24;
    } else {
      this.oppKoBlend = 0;
      if (opp.phase === "block") {
        const bp = this.oppBlockPulse;
        lArmX = -1.62 + bp * 0.18; lArmZ = -0.46;
        rArmX = -1.62 + bp * 0.18; rArmZ = 0.46;
        torsoYaw = 0;
        torsoTiltX = 0.14 - bp * 0.12;
        bodyY = -0.05;
        backShift += bp * 0.12;
        headX = 0.16;
        headY = 0;
      } else if (opp.phase === "dodgeL" || opp.phase === "dodgeR") {
        const curve = Math.sin(p * Math.PI);
        const dir = opp.phase === "dodgeL" ? 1 : -1;
        sideShift = dir * 0.56 * curve;
        bodyTiltZ = -dir * 0.3 * curve;
        torsoYaw = -dir * 0.32 * curve;
        bodyY = -0.1 * curve;
        lLegX = dir * 0.22 * curve;
        rLegX = -dir * 0.22 * curve;
        headY = 0;
      } else if (opp.phase === "stunned") {
        const wob = Math.sin(this.time * 24);
        bodyTiltX = -0.34 * Math.sin(p * Math.PI);
        bodyTiltZ = wob * 0.18;
        torsoYaw = wob * 0.22;
        lArmX = -0.28; lArmZ = 0.62;
        rArmX = -0.28; rArmZ = -0.62;
        headX = -0.32;
        headY = wob * 0.32;
      } else if (opp.phase === "windup") {
        if (opp.move === "heavy") {
          // Unmistakable telegraph: torso winds back, right fist cocks far back with glowing ring!
          torsoYaw = -0.68 * p;
          torsoTiltX = -0.16 * p;
          rArmX = -0.35 + p * 0.92;
          rArmZ = -0.78 - p * 0.42;
          lArmX = -1.25; lArmZ = 0.38;
          bodyY = -0.06 * p;
          rig.telegraph.visible = true;
          const pulse = 0.86 + Math.sin(this.time * 32) * 0.28;
          rig.telegraph.scale.setScalar(pulse);
          rig.telegraph.rotation.z = this.time * 6;
          headY = 0.45 * p;
        } else if (opp.move === "jabL") {
          torsoYaw = -0.38 * p;
          lArmX = -0.58;
          lArmZ = 0.32;
          headY = 0.2;
        } else {
          torsoYaw = 0.28 * p;
          rArmX = -0.58;
          rArmZ = -0.32;
          headY = -0.15;
        }
      } else if (opp.phase === "strike") {
        if (opp.move === "heavy") {
          // Full torso whip-through on power hook
          torsoYaw = -0.4 + p * 1.1;
          torsoTiltX = 0.28;
          rArmX = -1.85;
          rArmZ = 0.56;
          lArmX = -0.85; lArmZ = 0.45;
          backShift -= 0.24 * Math.sin(p * Math.PI);
          headY = -0.2;
        } else if (opp.move === "jabL") {
          torsoYaw = 0.34;
          torsoTiltX = 0.16;
          lArmX = -1.78;
          lArmZ = -0.1;
          backShift -= 0.14;
          headY = -0.15;
        } else {
          torsoYaw = -0.42;
          torsoTiltX = 0.16;
          rArmX = -1.78;
          rArmZ = 0.1;
          backShift -= 0.14;
          headY = 0.18;
        }
      } else {
        // Lively boxer footwork & rhythmic guard bounce
        const step = this.time * 5.2;
        const hop = Math.abs(Math.sin(step));
        bodyY = hop * 0.065;
        sideShift = Math.sin(step * 0.5) * 0.09;
        lLegX = Math.sin(step) * 0.18;
        rLegX = -Math.sin(step) * 0.18;
        torsoYaw = -0.24 + Math.sin(step * 0.5) * 0.12;
        lArmX = -1.1 + Math.sin(step) * 0.14;
        rArmX = -0.98 - Math.sin(step) * 0.14;
        headY = 0.18 - Math.sin(step * 0.5) * 0.1;
      }

      // Snappy head & torso recoil when taking a hit
      if (opp.hitFlash > 0.05) {
        const hf = opp.hitFlash;
        torsoTiltX -= hf * 0.34;
        headX -= hf * 0.48;
        headY += Math.sin(this.time * 38) * hf * 0.32;
      }
    }

    rig.root.position.set(
      basePos.x + this.tmpRight.x * sideShift + this.axis.x * backShift,
      WALK_Y + bodyY,
      basePos.z + this.tmpRight.z * sideShift + this.axis.z * backShift,
    );
    rig.body.rotation.set(bodyTiltX, 0, bodyTiltZ);
    rig.torso.rotation.set(torsoTiltX, torsoYaw, 0);
    rig.leftLeg.rotation.set(lLegX, 0, 0);
    rig.rightLeg.rotation.set(rLegX, 0, 0);
    rig.head.rotation.set(headX, headY, headZ);
    rig.leftArm.rotation.set(lArmX, 0, lArmZ);
    rig.rightArm.rotation.set(rArmX, 0, rArmZ);
  }

  dispose(): void {
    this.stop();
    this.mat.dispose();
    this.sparkGeo.dispose();
    this.ringGeo.dispose();
  }
}
