import * as THREE from "three";
import type { BrawlEvent, BrawlFighterState, BrawlMatchState, BrawlSide } from "../../../shared/src/brawl.ts";
import { otherSide } from "../../../shared/src/brawl.ts";
import { ballPart as ball, box, compose, cylPart as cyl } from "./models.ts";

const WALK_Y = 0.08;
const FIGHTER_DIST = 1.65;
const EYE_HEIGHT = 1.44;

interface Spark {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface OpponentRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  telegraph: THREE.Mesh;
  koStars: THREE.Group;
}

function buildOpponentRig(shirtColor: number, mat: THREE.Material): OpponentRig {
  const skin = 0xe9cfa6;
  const trousers = 0x2d3a4c;
  const root = new THREE.Group();
  const body = new THREE.Group();

  // Legs + torso
  const torso = new THREE.Mesh(compose([
    box(-0.12, 0.05, 0.03, 0.16, 0.1, 0.27, 0x2b221e),
    box(0.12, 0.05, 0.03, 0.16, 0.1, 0.27, 0x2b221e),
    cyl(-0.12, 0.35, 0, 0.092, 0.54, trousers),
    cyl(0.12, 0.35, 0, 0.092, 0.54, trousers),
    box(0, 0.64, 0, 0.4, 0.16, 0.23, trousers),
    box(0, 0.96, 0, 0.46, 0.44, 0.25, shirtColor),
  ]), mat);
  body.add(torso);

  // Separate head group for recoil & dizzy wobble
  const head = new THREE.Group();
  head.position.set(0, 1.34, 0);
  const headMesh = new THREE.Mesh(compose([
    ball(0, 0, 0, 0.185, skin),
    ball(0, 0.09, -0.02, 0.18, 0x3f2c1f, 0.12),
    // Angry eyebrows & expressive eyes
    box(-0.065, 0.055, 0.17, 0.07, 0.022, 0.022, 0x201712, { rz: -0.32 }),
    box(0.065, 0.055, 0.17, 0.07, 0.022, 0.022, 0x201712, { rz: 0.32 }),
    ball(-0.06, 0.015, 0.175, 0.022, 0x1b1512),
    ball(0.06, 0.015, 0.175, 0.022, 0x1b1512),
    // Grimacing mouth
    box(0, -0.065, 0.172, 0.085, 0.024, 0.02, 0x6b2824),
  ]), mat);
  head.add(headMesh);
  body.add(head);

  const makeArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.29, 1.12, 0.04);
    const arm = new THREE.Mesh(compose([
      cyl(0, -0.17, 0, 0.068, 0.34, shirtColor),
      cyl(0, -0.33, 0.06, 0.058, 0.22, skin, { rx: 0.55 }),
      ball(0, -0.43, 0.14, 0.09, skin),
    ]), mat);
    pivot.add(arm);
    body.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Heavy-windup telegraph ring around right fist
  const telegraph = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.18, 16),
    new THREE.MeshBasicMaterial({ color: 0xffb830, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthTest: false }),
  );
  telegraph.position.set(0, -0.43, 0.18);
  telegraph.visible = false;
  rightArm.add(telegraph);

  // Orbiting K.O. golden stars
  const koStars = new THREE.Group();
  koStars.position.set(0, 1.72, 0);
  koStars.visible = false;
  const starGeo = new THREE.OctahedronGeometry(0.065, 0);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  for (let i = 0; i < 4; i += 1) {
    const s = new THREE.Mesh(starGeo, starMat);
    const a = (i / 4) * Math.PI * 2;
    s.position.set(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3);
    koStars.add(s);
  }
  body.add(koStars);

  root.add(body);
  return { root, body, head, leftArm, rightArm, telegraph, koStars };
}

function buildFirstPersonArm(side: -1 | 1, shirtColor: number, mat: THREE.Material): THREE.Group {
  const skin = 0xe9cfa6;
  const cuff = 0xf4e8cf;
  const g = new THREE.Group();
  // Forearm extending toward -Z (forward from camera)
  const mesh = new THREE.Mesh(compose([
    // Sleeve
    cyl(0, -0.02, 0.24, 0.068, 0.34, shirtColor, { rx: Math.PI / 2 }),
    // Cuff band
    cyl(0, -0.02, 0.065, 0.064, 0.035, cuff, { rx: Math.PI / 2 }),
    // Wrist
    cyl(0, -0.015, -0.02, 0.054, 0.14, skin, { rx: Math.PI / 2 }),
    // Stylized fist + thumb
    box(0, -0.005, -0.11, 0.125, 0.115, 0.135, skin),
    box(-side * 0.065, 0.018, -0.09, 0.048, 0.052, 0.085, skin, { ry: side * 0.35 }),
    // Knuckle ridge
    box(0, 0.008, -0.172, 0.115, 0.075, 0.03, 0xdcb889),
  ]), mat);
  g.add(mesh);
  return g;
}

/**
 * 0.177: First-person 3D Park-Prügelei fight renderer.
 * Draws the player's animated first-person fists, the articulated 3D opponent in the real park,
 * telegraph cues, 3D impact sparks, camera punch-shake, and smooth camera entry/exit.
 */
export class ParkBrawlFightRenderer {
  readonly group = new THREE.Group();
  private readonly mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.04 });
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.055, 0);
  private readonly fpRoot = new THREE.Group();
  private fpLeft: THREE.Group | null = null;
  private fpRight: THREE.Group | null = null;
  private opp: OpponentRig | null = null;
  private sparks: Spark[] = [];

  private active = false;
  private center = new THREE.Vector3();
  private axis = new THREE.Vector3(0, 0, -1); // direction from local fighter toward opponent
  private startCamPos = new THREE.Vector3();
  private startCamLook = new THREE.Vector3();
  private entryBlend = 0;
  private shake = 0;
  private time = 0;
  private lastEventSeq = 0;
  private localShirt = 0xd45a3c;
  private oppShirt = 0x2f7d9a;

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpLook = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpCurLook = new THREE.Vector3();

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
    this.entryBlend = 0;
    this.shake = 0;
    this.time = 0;
    this.lastEventSeq = 0;
    this.localShirt = opts.localShirt;
    this.oppShirt = opts.oppShirt;

    this.fpLeft = buildFirstPersonArm(-1, this.localShirt, this.mat);
    this.fpRight = buildFirstPersonArm(1, this.localShirt, this.mat);
    this.fpRoot.add(this.fpLeft, this.fpRight);

    this.opp = buildOpponentRig(this.oppShirt, this.mat);
    const oppPos = this.center.clone().addScaledVector(this.axis, FIGHTER_DIST * 0.5);
    this.opp.root.position.set(oppPos.x, WALK_Y, oppPos.z);
    // Face back toward local fighter
    this.opp.root.rotation.y = Math.atan2(-this.axis.x, -this.axis.z);
    this.group.add(this.opp.root);
  }

  stop(): void {
    this.active = false;
    this.group.visible = false;
    this.clearRigs();
  }

  private clearRigs(): void {
    if (this.fpLeft) { this.fpRoot.remove(this.fpLeft); this.fpLeft = null; }
    if (this.fpRight) { this.fpRoot.remove(this.fpRight); this.fpRight = null; }
    if (this.opp) { this.group.remove(this.opp.root); this.opp = null; }
    for (const s of this.sparks) this.group.remove(s.mesh);
    this.sparks = [];
  }

  private spawnImpact(kind: BrawlEvent["kind"], onOpponent: boolean): void {
    const color =
      kind === "counterHit" || kind === "ko" ? 0xffd23f
      : kind === "heavyHit" || kind === "guardBreak" ? 0xff6b35
      : kind === "block" ? 0xa9d6ff
      : 0xfff3c4;
    const count = kind === "ko" ? 18 : kind === "counterHit" || kind === "heavyHit" ? 13 : 8;
    const base = this.center.clone().addScaledVector(this.axis, onOpponent ? 0.36 : -0.25);
    base.y = WALK_Y + 1.28;
    for (let i = 0; i < count; i += 1) {
      const m = new THREE.Mesh(
        this.sparkGeo,
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 }),
      );
      m.position.copy(base);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 2.4;
      this.group.add(m);
      this.sparks.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 1.0 + Math.random() * 2.1,
        vz: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.24,
      });
    }
  }

  update(dt: number, match: BrawlMatchState, localSide: BrawlSide, camera: THREE.PerspectiveCamera): void {
    if (!this.active) return;
    this.time += dt;
    this.entryBlend = Math.min(1, this.entryBlend + dt / 0.36);
    this.shake = Math.max(0, this.shake - dt * 3.8);

    const local = match.fighters[localSide];
    const oppSide = otherSide(localSide);
    const opp = match.fighters[oppSide];

    // React to new combat events (sparks + camera shake)
    if (match.lastEvent && match.lastEvent.seq !== this.lastEventSeq) {
      this.lastEventSeq = match.lastEvent.seq;
      const ev = match.lastEvent;
      if (ev.kind === "hit" || ev.kind === "heavyHit" || ev.kind === "counterHit" || ev.kind === "block" || ev.kind === "guardBreak" || ev.kind === "ko") {
        const hitOpp = ev.target === oppSide;
        this.spawnImpact(ev.kind, hitOpp);
        if (ev.target === localSide) {
          this.shake = Math.max(this.shake, ev.kind === "heavyHit" || ev.kind === "counterHit" || ev.kind === "ko" ? 1.0 : ev.kind === "block" ? 0.35 : 0.62);
        } else {
          this.shake = Math.max(this.shake, ev.kind === "heavyHit" || ev.kind === "counterHit" || ev.kind === "ko" ? 0.45 : 0.2);
        }
      }
    }

    // Compute lateral dodge offset & roll for local camera
    let dodgeOffset = 0;
    let dodgeRoll = 0;
    if (local.phase === "dodgeL" || local.phase === "dodgeR") {
      const p = local.stateDur > 0 ? Math.min(1, local.stateTime / local.stateDur) : 0;
      const curve = Math.sin(p * Math.PI);
      const dir = local.phase === "dodgeL" ? -1 : 1;
      dodgeOffset = dir * 0.42 * curve;
      dodgeRoll = -dir * 0.11 * curve;
    }

    // Right vector perpendicular to axis
    this.tmpRight.crossVectors(this.axis, this.tmpUp).normalize();

    const eyePos = this.tmpPos
      .copy(this.center)
      .addScaledVector(this.axis, -FIGHTER_DIST * 0.5)
      .addScaledVector(this.tmpRight, dodgeOffset);
    eyePos.y = WALK_Y + EYE_HEIGHT + Math.sin(this.time * 3.2) * 0.018;
    if (local.phase === "ko") {
      eyePos.y = WALK_Y + 0.65;
    }

    // Add punch shake
    if (this.shake > 0.01) {
      const s = this.shake * 0.09;
      eyePos.x += (Math.random() - 0.5) * s;
      eyePos.y += (Math.random() - 0.5) * s;
      eyePos.z += (Math.random() - 0.5) * s;
    }

    const lookAt = this.tmpLook
      .copy(this.center)
      .addScaledVector(this.axis, FIGHTER_DIST * 0.48);
    lookAt.y = WALK_Y + (opp.phase === "ko" ? 0.72 : 1.24);

    // Smoothly ease from initial park camera into first-person
    const ease = 1 - Math.pow(1 - this.entryBlend, 3);
    camera.position.lerpVectors(this.startCamPos, eyePos, ease);
    const curLook = this.tmpCurLook.lerpVectors(this.startCamLook, lookAt, ease);
    camera.lookAt(curLook);
    if (Math.abs(dodgeRoll) > 0.001) {
      camera.rotateZ(dodgeRoll * ease);
    }

    // Position first-person hands right in front of camera
    this.fpRoot.position.copy(camera.position);
    this.fpRoot.quaternion.copy(camera.quaternion);
    this.fpRoot.visible = ease > 0.45 && local.phase !== "ko";
    this.animateFirstPersonHands(local);

    // Animate 3D opponent
    if (this.opp) {
      this.animateOpponent(this.opp, opp);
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
      sp.vy -= 6.5 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      sp.mesh.rotation.x += dt * 9;
      sp.mesh.rotation.y += dt * 7;
      const frac = 1 - sp.life / sp.maxLife;
      sp.mesh.scale.setScalar(0.5 + frac * 0.9);
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = frac;
    }
  }

  private animateFirstPersonHands(f: BrawlFighterState): void {
    if (!this.fpLeft || !this.fpRight) return;
    const bobX = Math.sin(this.time * 2.8) * 0.012;
    const bobY = Math.cos(this.time * 5.6) * 0.01;

    // Base guard pose in camera space (+X right, +Y up, -Z forward)
    let lx = -0.25 + bobX;
    let ly = -0.22 + bobY;
    let lz = -0.36;
    let lrx = 0.25;
    let lry = -0.18;

    let rx = 0.25 - bobX;
    let ry = -0.22 - bobY;
    let rz = -0.36;
    let rrx = 0.25;
    let rry = 0.18;

    const p = f.stateDur > 0 ? Math.min(1, f.stateTime / f.stateDur) : 0;

    if (f.phase === "block") {
      lx = -0.12; ly = -0.09; lz = -0.31; lrx = 0.55; lry = -0.45;
      rx = 0.12; ry = -0.09; rz = -0.31; rrx = 0.55; rry = 0.45;
    } else if (f.phase === "stunned") {
      lx = -0.34; ly = -0.34; lz = -0.32; lrx = -0.25;
      rx = 0.34; ry = -0.34; rz = -0.32; rrx = -0.25;
    } else if (f.move === "jabL") {
      const ext = f.phase === "windup" ? -0.12 * p : f.phase === "strike" ? 1 : 1 - p;
      lx = -0.25 + ext * 0.2;
      ly = -0.22 + ext * 0.13;
      lz = -0.36 - ext * 0.42;
      lry = -0.18 - ext * 0.3;
    } else if (f.move === "jabR") {
      const ext = f.phase === "windup" ? -0.12 * p : f.phase === "strike" ? 1 : 1 - p;
      rx = 0.25 - ext * 0.2;
      ry = -0.22 + ext * 0.13;
      rz = -0.36 - ext * 0.42;
      rry = 0.18 + ext * 0.3;
    } else if (f.move === "heavy") {
      if (f.phase === "windup") {
        // Dramatic pull-back
        rx = 0.25 + p * 0.22;
        ry = -0.22 - p * 0.05;
        rz = -0.36 + p * 0.16;
        rry = 0.18 - p * 0.55;
      } else if (f.phase === "strike") {
        // Big power hook swing across center
        rx = 0.47 - p * 0.62;
        ry = -0.24 + Math.sin(p * Math.PI) * 0.18;
        rz = -0.22 - Math.sin(p * Math.PI) * 0.48;
        rry = -0.35 + p * 1.15;
      } else if (f.phase === "recover") {
        rx = -0.15 + p * 0.4;
        ry = -0.22;
        rz = -0.5 + p * 0.14;
        rry = 0.6 - p * 0.42;
      }
    }

    this.fpLeft.position.set(lx, ly, lz);
    this.fpLeft.rotation.set(lrx, lry, 0);
    this.fpRight.position.set(rx, ry, rz);
    this.fpRight.rotation.set(rrx, rry, 0);
  }

  private animateOpponent(rig: OpponentRig, opp: BrawlFighterState): void {
    const basePos = this.center.clone().addScaledVector(this.axis, FIGHTER_DIST * 0.5);
    const p = opp.stateDur > 0 ? Math.min(1, opp.stateTime / opp.stateDur) : 0;

    let sideShift = 0;
    let bodyTiltX = 0;
    let bodyTiltZ = 0;
    let bodyY = 0;
    let lArmX = -0.65;
    let lArmZ = 0.16;
    let rArmX = -0.65;
    let rArmZ = -0.16;

    rig.telegraph.visible = false;
    rig.koStars.visible = opp.phase === "ko";

    if (opp.phase === "ko") {
      bodyY = -0.45;
      bodyTiltX = -0.55;
      lArmX = -0.2;
      rArmX = -0.2;
      rig.koStars.rotation.y = this.time * 4.5;
      rig.head.rotation.z = Math.sin(this.time * 5.2) * 0.22;
    } else if (opp.phase === "block") {
      lArmX = -1.48; lArmZ = -0.45;
      rArmX = -1.48; rArmZ = 0.45;
      bodyTiltX = 0.08;
      rig.head.rotation.set(0.12, 0, 0);
    } else if (opp.phase === "dodgeL" || opp.phase === "dodgeR") {
      const curve = Math.sin(p * Math.PI);
      const dir = opp.phase === "dodgeL" ? 1 : -1; // from opp perspective
      sideShift = dir * 0.44 * curve;
      bodyTiltZ = -dir * 0.26 * curve;
      bodyY = -0.08 * curve;
      rig.head.rotation.set(0, 0, 0);
    } else if (opp.phase === "stunned") {
      bodyTiltX = -0.32 * Math.sin(p * Math.PI);
      bodyTiltZ = Math.sin(this.time * 26) * 0.14;
      lArmX = -0.2; lArmZ = 0.55;
      rArmX = -0.2; rArmZ = -0.55;
      rig.head.rotation.set(-0.28, Math.sin(this.time * 22) * 0.25, 0);
    } else if (opp.phase === "windup") {
      if (opp.move === "heavy") {
        // Clear telegraph: pull right arm far back + golden-orange warning ring!
        rArmX = -0.35 + p * 0.85;
        rArmZ = -0.75 - p * 0.35;
        bodyTiltX = -0.18 * p;
        rig.telegraph.visible = true;
        const pulse = 0.85 + Math.sin(this.time * 28) * 0.28;
        rig.telegraph.scale.setScalar(pulse);
      } else if (opp.move === "jabL") {
        lArmX = -0.45;
      } else {
        rArmX = -0.45;
      }
      rig.head.rotation.set(0, 0, 0);
    } else if (opp.phase === "strike") {
      if (opp.move === "heavy") {
        rArmX = -1.75;
        rArmZ = 0.45;
        bodyTiltX = 0.28;
      } else if (opp.move === "jabL") {
        lArmX = -1.65;
        bodyTiltX = 0.16;
      } else {
        rArmX = -1.65;
        bodyTiltX = 0.16;
      }
      rig.head.rotation.set(0, 0, 0);
    } else {
      // Idle bounce
      bodyY = Math.abs(Math.sin(this.time * 4.5)) * 0.04;
      lArmX = -0.75 + Math.sin(this.time * 4.5) * 0.12;
      rArmX = -0.75 - Math.sin(this.time * 4.5) * 0.12;
      rig.head.rotation.set(0, Math.sin(this.time * 2.1) * 0.08, 0);
    }

    // Recoil on hitFlash
    if (opp.hitFlash > 0.05 && opp.phase !== "ko") {
      bodyTiltX -= opp.hitFlash * 0.24;
      rig.head.rotation.x -= opp.hitFlash * 0.32;
    }

    rig.root.position.set(
      basePos.x + this.tmpRight.x * sideShift,
      WALK_Y + bodyY,
      basePos.z + this.tmpRight.z * sideShift,
    );
    rig.body.rotation.set(bodyTiltX, 0, bodyTiltZ);
    rig.leftArm.rotation.set(lArmX, 0, lArmZ);
    rig.rightArm.rotation.set(rArmX, 0, rArmZ);
  }

  dispose(): void {
    this.clearRigs();
    this.mat.dispose();
    this.sparkGeo.dispose();
  }
}
